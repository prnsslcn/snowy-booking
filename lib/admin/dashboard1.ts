import 'server-only';

import { requireAdmin } from '@/lib/admin/auth';
import { getDashboard, type DashboardData } from '@/lib/admin/bookings';
import { getSales, getSeasonRange } from '@/lib/admin/sales';
import { getSuspicious, type SuspiciousReason } from '@/lib/admin/suspicious';
import { kstToday } from '@/lib/policy/booking-window';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * /admin1 대시보드(Dashboard v21 UI) — 기존 대시보드 데이터 + 앞으로 14일 상품별 점유(점 격자 7일 × 2 구간),
 * 앞으로 7일 상품별 예약 금액·점유(막대·게이지), 이용일별 금액.
 * 매출 기준은 매출 화면(lib/admin/sales.ts)과 같다(이용일 기준, 온라인만).
 */
export interface WeekCell {
  sold: number;
  total: number;
  /** open·sold_out 외(휴장·잠금·시즌 외·영업 종료)는 운영 안 함 */
  dayStatus: string;
}

export interface Dashboard1Data extends DashboardData {
  /** 오늘부터 14일 */
  days: string[];
  grid: { type: string; name: string; cells: WeekCell[] }[];
  /** 앞으로 7일(오늘 포함) */
  next7: {
    amount: number;
    count: number;
    byType: { type: string; name: string; amount: number; count: number; sold: number; capacity: number }[];
    byDate: { date: string; amount: number; count: number }[];
  };
  /** 내일 점유(게이지 '내일') */
  tomorrow: { sold: number; total: number };
  /** 전체 기간 매출 — 이번 시즌 첫 매출 이용일 ~ 시즌 끝(getSeasonRange, 없으면 null), 매출 화면과 같은 기준(확정·입실·퇴실 + 취소 후 남은 금액) */
  allTime: { amount: number; count: number; from: string | null; to: string | null };
  /** 의심 예약(2026-12-06, 점유율 게이지 자리) — 확실 · 동명이인 가능 수, 확실의 이용 전 예약 수, 의심 예약 화면 정렬 순 앞 4덩어리(lib/admin/suspicious.ts) */
  suspicious: {
    strong: number;
    weak: number;
    upcoming: number;
    top: { strength: 'strong' | 'weak'; title: string; why: string; total: number; upcoming: number }[];
  };
}

/** 대시보드 카드 한 줄 설명 — 묶인 이유 중 가장 센 것 하나 */
function whyText(reasons: SuspiciousReason[]): string {
  const pick = (k: SuspiciousReason['kind']) => reasons.find((r) => r.kind === k);
  const r = pick('over_phone') ?? pick('name_change') ?? pick('typo') ?? pick('burst') ?? pick('same_name');
  switch (r?.kind) {
    case 'over_phone':
      return `한 번호 ${r.count}건`;
    case 'name_change':
      return `한 번호 · 이름 ${r.names.length}개`;
    case 'typo':
      return '번호 오타로 보임';
    case 'burst':
      return `${r.minutes}분 안 연속 결제`;
    case 'same_name':
      return `같은 이름 · 번호 ${r.phones}개 (동명이인 가능)`;
    default:
      return '';
  }
}

export async function getDashboard1(): Promise<Dashboard1Data> {
  await requireAdmin();
  const today = kstToday();
  const base = new Date(`${today}T00:00:00Z`);
  const days = Array.from({ length: 14 }, (_, i) => new Date(base.getTime() + i * 86400000).toISOString().slice(0, 10));
  const supabase = createAdminClient();

  // 전체 기간(운영자 2026-12-06) = 이번 시즌(매년 11월 1일 초기화) 첫 매출 이용일 ~ 운영 설정 시즌 끝(getSeasonRange)
  const [d, avail, sales, season, sus] = await Promise.all([
    getDashboard(),
    supabase.rpc('availability', { p_from: days[0], p_to: days[13] }),
    getSales(days[0], days[6]),
    getSeasonRange(),
    getSuspicious(),
  ]);
  const all = season ? await getSales(season.from, season.to) : null;

  type A = { date: string; type: string; total_units: number; remaining: number; day_status: string };
  const rows = (avail.data ?? []) as unknown as A[];
  const cell = (day: string, type: string): WeekCell => {
    const r = rows.find((x) => x.date === day && x.type === type);
    return r ? { sold: Math.max(0, r.total_units - r.remaining), total: r.total_units, dayStatus: r.day_status } : { sold: 0, total: 0, dayStatus: 'none' };
  };
  const grid = d.occupancy.map((o) => ({ type: o.type, name: o.name, cells: days.map((day) => cell(day, o.type)) }));
  const tomorrow = grid.reduce(
    (acc, g) => {
      const c = g.cells[1];
      const open = c.dayStatus === 'open' || c.dayStatus === 'sold_out';
      return { sold: acc.sold + (open ? c.sold : 0), total: acc.total + (open ? c.total : 0) };
    },
    { sold: 0, total: 0 },
  );
  const byDateMap = new Map(sales.byDate.map((x) => [x.date, x]));

  return {
    ...d,
    days,
    grid,
    tomorrow,
    next7: {
      amount: sales.total.amount,
      count: sales.total.count,
      byType: sales.byType.map((t) => ({ type: t.type, name: t.name, amount: t.amount, count: t.count, sold: t.sold, capacity: t.capacity })),
      byDate: days.slice(0, 7).map((date) => ({ date, amount: byDateMap.get(date)?.amount ?? 0, count: byDateMap.get(date)?.count ?? 0 })),
    },
    allTime: { amount: all?.total.amount ?? 0, count: all?.total.count ?? 0, from: season?.from ?? null, to: season?.to ?? null },
    suspicious: {
      strong: sus.groups.filter((g) => g.strength === 'strong').length,
      weak: sus.groups.filter((g) => g.strength === 'weak').length,
      upcoming: sus.groups.filter((g) => g.strength === 'strong').reduce((a, g) => a + g.upcoming, 0),
      top: sus.groups.slice(0, 4).map((g) => ({
        strength: g.strength,
        title: g.names.join(' · '),
        why: whyText(g.reasons),
        total: g.bookings.length,
        upcoming: g.upcoming,
      })),
    },
  };
}

/** 예약 관리 위 요약 4칸 */
export interface BookingCounts {
  today: number;
  upcoming: number;
  stuck: number;
  pending: number;
}

export async function getBookingCounts(): Promise<BookingCounts> {
  await requireAdmin();
  const supabase = createAdminClient();
  const today = kstToday();
  const head = { count: 'exact' as const, head: true };
  const [t, u, s, p] = await Promise.all([
    supabase.from('bookings').select('id', head).eq('date', today).in('status', ['confirmed', 'checked_in', 'checked_out']),
    supabase.from('bookings').select('id', head).gte('date', today).in('status', ['confirmed', 'checked_in', 'checked_out']),
    supabase.from('bookings').select('id', head).eq('status', 'cancel_requested'),
    supabase.from('bookings').select('id', head).eq('status', 'pending_payment'),
  ]);
  return { today: t.count ?? 0, upcoming: u.count ?? 0, stuck: s.count ?? 0, pending: p.count ?? 0 };
}
