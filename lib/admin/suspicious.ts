import 'server-only';

import { requireAdmin } from '@/lib/admin/auth';
import { REVENUE_STATUSES, seatLabel } from '@/lib/admin/labels';
import { kstToday } from '@/lib/policy/booking-window';
import { MAX_SEASON_PER_PHONE } from '@/lib/site-config';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchAll } from '@/lib/supabase/fetch-all';

/*
  의심 예약(2026-12-06, 되팔이 방지) — 이번 시즌(이용일 11월 1일 ~ 다음 해 10월 31일) 온라인 예약
  (확정 · 입실 · 퇴실, 취소 · 환불 제외)을 '한 사람으로 보이는 덩어리'로 묶어 시즌 상한(MAX_SEASON_PER_PHONE)을 넘는 것만 보여 준다.

  묶는 단위는 휴대폰번호. 번호끼리 아래처럼 잇는다.
    강함 · 오타      같은 이름 + 번호가 한 자리 다르거나 이웃한 두 자리가 바뀜(곽병렬 사례)
    강함 · 연속 결제  같은 이름 + 다른 번호로 BURST_MINUTES 안에 결제
    (같은 번호에 이름이 여러 개면 번호 자체가 한 단위라 이미 한 덩어리 — '이름 바꿈'으로 표시)
  강한 연결로 묶인 덩어리가 상한을 넘으면 '확실'.
  이름만 같고 위 연결이 없는 번호들은 합치지 않는다(김민정 같은 흔한 이름은 동명이인일 수 있음).
  대신 그 번호들을 합친 건수가 상한을 넘으면 '동명이인 가능'으로 따로, 번호별로 나눠 보여 준다.
  판단과 취소는 관리자가 예약 상세에서. 자동으로 취소하지 않는다.
*/

/** 같은 이름이 다른 번호로 이 시간 안에 결제하면 한 사람으로 본다 */
const BURST_MINUTES = 30;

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

export type SuspiciousReason =
  | { kind: 'over_phone'; phone: string; count: number }
  | { kind: 'name_change'; phone: string; names: string[] }
  | { kind: 'typo'; a: string; b: string; name: string }
  | { kind: 'burst'; a: string; b: string; name: string; minutes: number }
  | { kind: 'same_name'; name: string; phones: number };

export interface SuspiciousGroup {
  /** strong = 같은 번호 · 오타 · 연속 결제로 이어진 한 사람, weak = 이름만 같은 번호들(동명이인 가능) */
  strength: 'strong' | 'weak';
  key: string;
  names: string[];
  phones: string[];
  reasons: SuspiciousReason[];
  /** 이용일 순 */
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

/** 번호 오타로 볼 만큼 가까운지 — 한 자리 바뀜 · 빠짐 · 더해짐, 또는 이웃한 두 자리 자리바뀜 */
export function nearPhone(a: string, b: string): boolean {
  if (a === b) return false;
  if (a.length === b.length) {
    const diff: number[] = [];
    for (let i = 0; i < a.length && diff.length <= 2; i++) if (a[i] !== b[i]) diff.push(i);
    if (diff.length === 1) return true;
    return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
  }
  if (Math.abs(a.length - b.length) !== 1) return false;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < s.length && s[i] === l[i]) i++;
  return s.slice(i) === l.slice(i + 1);
}

export async function getSuspicious(): Promise<{ groups: SuspiciousGroup[]; season: { from: string; to: string }; today: string; max: number; burstMinutes: number }> {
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

  const items: SuspiciousBooking[] = ((data ?? []) as unknown as Row[])
    .filter((r) => r.guest_phone)
    .map((r) => ({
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
    }));

  // 번호 → 예약
  const byPhone = new Map<string, SuspiciousBooking[]>();
  for (const b of items) byPhone.set(b.guestPhone, [...(byPhone.get(b.guestPhone) ?? []), b]);
  const phones = [...byPhone.keys()];
  const namesOf = (p: string) => [...new Set(byPhone.get(p)!.map((b) => b.guestName))];
  const keysOf = (p: string) => new Set(byPhone.get(p)!.map((b) => nameKey(b.guestName)).filter(Boolean));

  // 이름 → 번호들
  const phonesByName = new Map<string, Set<string>>();
  for (const p of phones) for (const k of keysOf(p)) phonesByName.set(k, (phonesByName.get(k) ?? new Set()).add(p));

  // 강한 연결 — 유니온 파인드
  const parent = new Map(phones.map((p) => [p, p]));
  const find = (p: string): string => {
    let r = p;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(p, r);
    return r;
  };
  const edges: SuspiciousReason[] = [];
  for (const [k, set] of phonesByName) {
    const list = [...set];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const [a, b] = [list[i], list[j]];
        const nameA = byPhone.get(a)!.filter((x) => nameKey(x.guestName) === k);
        const nameB = byPhone.get(b)!.filter((x) => nameKey(x.guestName) === k);
        let reason: SuspiciousReason | null = null;
        if (nearPhone(a, b)) reason = { kind: 'typo', a, b, name: nameA[0].guestName };
        else {
          let best = Infinity;
          for (const x of nameA) for (const y of nameB) best = Math.min(best, Math.abs(Date.parse(x.createdAt) - Date.parse(y.createdAt)) / 60000);
          if (best <= BURST_MINUTES) reason = { kind: 'burst', a, b, name: nameA[0].guestName, minutes: Math.round(best) };
        }
        if (reason) {
          edges.push(reason);
          parent.set(find(a), find(b));
        }
      }
    }
  }

  const comps = new Map<string, string[]>();
  for (const p of phones) comps.set(find(p), [...(comps.get(find(p)) ?? []), p]);

  const sortBookings = (list: SuspiciousBooking[]) => list.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const make = (strength: SuspiciousGroup['strength'], key: string, ps: string[], reasons: SuspiciousReason[]): SuspiciousGroup => {
    const bookings = sortBookings(ps.flatMap((p) => byPhone.get(p)!));
    return {
      strength,
      key,
      names: [...new Set(bookings.map((b) => b.guestName))],
      phones: ps,
      reasons,
      bookings,
      upcoming: bookings.filter((b) => b.date >= today).length,
    };
  };

  const out: SuspiciousGroup[] = [];
  const shown = new Set<string>(); // 확실 덩어리에 들어간 번호

  for (const [root, ps] of comps) {
    const total = ps.reduce((s, p) => s + byPhone.get(p)!.length, 0);
    if (total <= MAX_SEASON_PER_PHONE) continue;
    const set = new Set(ps);
    const reasons: SuspiciousReason[] = [];
    for (const p of ps) {
      const n = byPhone.get(p)!.length;
      if (n > MAX_SEASON_PER_PHONE) reasons.push({ kind: 'over_phone', phone: p, count: n });
      const names = namesOf(p);
      if (new Set(names.map(nameKey)).size > 1) reasons.push({ kind: 'name_change', phone: p, names });
    }
    reasons.push(...edges.filter((e) => (e.kind === 'typo' || e.kind === 'burst') && set.has(e.a)));
    out.push(make('strong', `s:${root}`, ps, reasons));
    ps.forEach((p) => shown.add(p));
  }

  // 동명이인 가능 — 이름만 같은 번호(확실 덩어리에 이미 든 번호는 빼고), 덩어리 2개 이상, 합쳐서 상한 초과
  for (const [k, set] of phonesByName) {
    const ps = [...set].filter((p) => !shown.has(p));
    if (new Set(ps.map(find)).size < 2) continue;
    // 그 이름으로 잡힌 예약만 센다(같은 번호의 다른 이름 예약은 이 이름과 무관)
    const bookings = sortBookings(ps.flatMap((p) => byPhone.get(p)!.filter((b) => nameKey(b.guestName) === k)));
    if (bookings.length <= MAX_SEASON_PER_PHONE) continue;
    out.push({
      strength: 'weak',
      key: `w:${k}`,
      names: [...new Set(bookings.map((b) => b.guestName))],
      phones: ps,
      reasons: [{ kind: 'same_name', name: bookings[0].guestName, phones: ps.length }],
      bookings,
      upcoming: bookings.filter((b) => b.date >= today).length,
    });
  }

  // 확실 먼저 → 이용 전 많은 순 → 시즌 건수 많은 순
  out.sort(
    (a, b) =>
      Number(b.strength === 'strong') - Number(a.strength === 'strong') ||
      b.upcoming - a.upcoming ||
      b.bookings.length - a.bookings.length ||
      a.key.localeCompare(b.key),
  );
  return { groups: out, season: { from, to }, today, max: MAX_SEASON_PER_PHONE, burstMinutes: BURST_MINUTES };
}
