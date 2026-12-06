import 'server-only';

import { requireAdmin } from '@/lib/admin/auth';
import { REVENUE_STATUSES, seatLabel } from '@/lib/admin/labels';
import { kstToday } from '@/lib/policy/booking-window';
import { MAX_SEASON_PER_PHONE } from '@/lib/site-config';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchAll } from '@/lib/supabase/fetch-all';

/*
  의심 예약(2026-12-06, 되팔이 방지) — 이번 시즌(이용일 11월 1일 ~ 다음 해 10월 31일) 온라인 예약 중
  ① 한 번호로 시즌 상한(MAX_SEASON_PER_PHONE)을 넘게 잡힌 예약(0018 이전에 잡힌 것)
  ② 같은 이름이 번호 여러 개로 합쳐서 상한을 넘게 잡은 예약(번호 돌려쓰기 의심 — 흔한 이름은 동명이인일 수 있음)
  세는 예약 = 확정 · 입실 · 퇴실(DB 상한과 같은 기준, 취소 · 환불 제외). 판단과 취소는 관리자가 예약 상세에서.
*/

export interface SuspiciousBooking {
  id: string;
  lookupCode: string | null;
  date: string;
  typeName: string;
  unitLabel: string | null;
  guestName: string;
  guestPhone: string;
  amount: number;
  status: string;
  createdAt: string;
}

export interface SuspiciousGroup {
  kind: 'phone' | 'name';
  /** phone = 숫자만 남긴 번호, name = 공백을 뺀 이름 */
  key: string;
  names: string[];
  phones: string[];
  bookings: SuspiciousBooking[];
  /** 오늘 이후 이용일 건수 */
  upcoming: number;
}

type Row = {
  id: string;
  lookup_code: string | null;
  date: string;
  type: string;
  guest_name: string;
  guest_phone: string | null;
  amount: number;
  status: string;
  created_at: string;
  units: { label: string } | null;
  product_types: { name: string } | null;
};

export function seasonStart(today: string): string {
  const [y, m] = today.split('-').map(Number);
  return `${m >= 11 ? y : y - 1}-11-01`;
}

const nameKey = (n: string) => n.replace(/\s+/g, '');

export async function getSuspicious(): Promise<{ groups: SuspiciousGroup[]; season: { from: string; to: string }; today: string; max: number }> {
  await requireAdmin();
  const today = kstToday();
  const from = seasonStart(today);
  const to = `${Number(from.slice(0, 4)) + 1}-10-31`;
  const supabase = createAdminClient();
  const { data, error } = await fetchAll((a, b) =>
    supabase
      .from('bookings')
      .select('id, lookup_code, date, type, guest_name, guest_phone, amount, status, created_at, units(label), product_types(name)')
      .eq('source', 'online')
      .in('status', [...REVENUE_STATUSES])
      .gte('date', from)
      .lte('date', to)
      .order('id')
      .range(a, b),
  );
  if (error) throw new Error(error.message);

  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.guest_phone);
  const toItem = (r: Row): SuspiciousBooking => ({
    id: r.id,
    lookupCode: r.lookup_code,
    date: r.date,
    typeName: r.product_types?.name ?? r.type,
    unitLabel: seatLabel({ status: r.status, type: r.type, label: r.units?.label }),
    guestName: r.guest_name,
    guestPhone: r.guest_phone!,
    amount: r.amount,
    status: r.status,
    createdAt: r.created_at,
  });

  const group = (kind: SuspiciousGroup['kind'], key: string, list: Row[]): SuspiciousGroup => {
    const bookings = list.map(toItem).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    return {
      kind,
      key,
      names: [...new Set(bookings.map((b) => b.guestName))],
      phones: [...new Set(bookings.map((b) => b.guestPhone))],
      bookings,
      upcoming: bookings.filter((b) => b.date >= today).length,
    };
  };

  const by = (f: (r: Row) => string) => {
    const m = new Map<string, Row[]>();
    for (const r of rows) {
      const k = f(r);
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return m;
  };

  const out: SuspiciousGroup[] = [];
  // ① 번호당 상한 초과
  for (const [phone, list] of by((r) => r.guest_phone!)) {
    if (list.length > MAX_SEASON_PER_PHONE) out.push(group('phone', phone, list));
  }
  // ② 같은 이름 · 번호 2개 이상 · 합계 상한 초과
  for (const [name, list] of by((r) => nameKey(r.guest_name))) {
    if (name && list.length > MAX_SEASON_PER_PHONE && new Set(list.map((r) => r.guest_phone)).size > 1) out.push(group('name', name, list));
  }

  // 남은(이용 전) 건이 많은 순 → 전체 건수 순
  out.sort((a, b) => b.upcoming - a.upcoming || b.bookings.length - a.bookings.length || a.key.localeCompare(b.key));
  return { groups: out, season: { from, to }, today, max: MAX_SEASON_PER_PHONE };
}
