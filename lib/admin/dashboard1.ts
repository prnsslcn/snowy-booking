import 'server-only';

import { requireAdmin } from '@/lib/admin/auth';
import { getDashboard, type DashboardData } from '@/lib/admin/bookings';
import { getSales } from '@/lib/admin/sales';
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
  /** 전체 매출 — 첫 매출 이용일 ~ 결제된 마지막 이용일(없으면 null), 매출 화면과 같은 기준(확정·입실·퇴실 + 취소 후 남은 금액) */
  allTime: { amount: number; count: number; from: string | null; to: string | null };
}

export async function getDashboard1(): Promise<Dashboard1Data> {
  await requireAdmin();
  const today = kstToday();
  const base = new Date(`${today}T00:00:00Z`);
  const days = Array.from({ length: 14 }, (_, i) => new Date(base.getTime() + i * 86400000).toISOString().slice(0, 10));
  const supabase = createAdminClient();

  // 전체 매출 기간 = 첫 매출 이용일 ~ 결제된 마지막 이용일(운영자 2026-12-02 — 이번 달 매출보다 작아지지 않게 앞날 결제도 포함).
  // 후보는 온라인 예약의 가장 이른·늦은 이용일, 그 사이를 매출 화면과 같은 기준으로 합산한 뒤 금액이 0보다 큰 처음·마지막 날
  const paidStatuses = ['confirmed', 'checked_in', 'checked_out', 'refunded'];
  const [d, avail, sales, first, last] = await Promise.all([
    getDashboard(),
    supabase.rpc('availability', { p_from: days[0], p_to: days[13] }),
    getSales(days[0], days[6]),
    supabase.from('bookings').select('date').eq('source', 'online').in('status', paidStatuses).order('date', { ascending: true }).limit(1).maybeSingle(),
    supabase.from('bookings').select('date').eq('source', 'online').in('status', paidStatuses).order('date', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const all = first.data?.date && last.data?.date ? await getSales(first.data.date, last.data.date) : null;
  const sold = all?.byDate.filter((r) => r.amount > 0) ?? []; // 이용일 내림차순
  const allFrom = sold.at(-1)?.date ?? null;
  const allTo = sold[0]?.date ?? null;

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
    allTime: { amount: all?.total.amount ?? 0, count: all?.total.count ?? 0, from: allFrom, to: allTo },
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
