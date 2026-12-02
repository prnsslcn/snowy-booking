import type { Metadata } from 'next';

import { Bookings1 } from '@/components/admin1/v21/Bookings';
import { requireAdmin } from '@/lib/admin/auth';
import { listBookings, PAGE_SIZE, SORTS, STATUS_FILTERS, type BookingSort, type ListFilters, type StatusFilter } from '@/lib/admin/bookings';
import { getBookingCounts } from '@/lib/admin/dashboard1';
import { kstToday } from '@/lib/policy/booking-window';

export const metadata: Metadata = { title: '예약 관리' };
export const dynamic = 'force-dynamic';

type SP = { q?: string; status?: string; from?: string; to?: string; sort?: string; page?: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function Bookings1Page({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin(); // 레이아웃 확인은 화면 이동(RSC) 요청에서 건너뛰어질 수 있어 화면마다 다시 확인
  const sp = await searchParams;
  const filters: ListFilters = {
    q: sp.q?.slice(0, 40),
    status: sp.status && sp.status in STATUS_FILTERS ? (sp.status as StatusFilter) : 'confirmed', // 기본은 예약 확정만(2026-12-02)
    from: sp.from && DATE_RE.test(sp.from) ? sp.from : undefined,
    to: sp.to && DATE_RE.test(sp.to) ? sp.to : undefined,
    sort: sp.sort && sp.sort in SORTS ? (sp.sort as BookingSort) : undefined,
    page: Number(sp.page) || 1,
  };
  const [{ items, total }, counts] = await Promise.all([listBookings(filters), getBookingCounts()]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <Bookings1
      items={items}
      total={total}
      page={Math.min(filters.page ?? 1, pages)}
      pages={pages}
      counts={counts}
      today={kstToday()}
      filters={{ status: filters.status ?? 'confirmed', q: filters.q ?? '', from: filters.from, to: filters.to, sort: filters.sort }}
      // '예약 확정'을 맨 앞에
      statuses={Object.entries(STATUS_FILTERS)
        .map(([value, v]) => ({ value, label: v.label }))
        .sort((a, b) => Number(b.value === 'confirmed') - Number(a.value === 'confirmed'))}
      sorts={Object.entries(SORTS).map(([value, label]) => ({ value, label }))}
    />
  );
}
