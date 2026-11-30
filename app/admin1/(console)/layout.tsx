import { AppShell, type Notice } from '@/components/admin1/v21/AppShell';
import { requireAdmin } from '@/lib/admin/auth';
import { formatDateTimeKorean } from '@/lib/format';
import { kstToday } from '@/lib/policy/booking-window';
import { createAdminClient } from '@/lib/supabase/admin';

/** 로그인한 관리자만 — 아니면 /admin/login 으로(proxy 도 /admin* 을 막는다). */
export const dynamic = 'force-dynamic';

export default async function Console1Layout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  // 위 막대 종 아이콘: 환불 처리 중(멈춘 취소) 예약
  const { data } = await createAdminClient()
    .from('bookings')
    .select('id, guest_name, date, cancel_error, created_at')
    .eq('status', 'cancel_requested')
    .order('date')
    .limit(10);
  const notices: Notice[] = (data ?? []).map((b) => ({
    id: b.id,
    title: b.cancel_error ? '환불 실패 — 재시도 필요' : '환불 처리 중',
    text: `${b.guest_name} · ${Number(b.date.slice(5, 7))}월 ${Number(b.date.slice(8))}일 이용`,
    time: formatDateTimeKorean(b.created_at).slice(5, 10),
    href: `/admin1/bookings/${b.id}`,
    icon: 'alert',
  }));
  return (
    <AppShell email={admin.email} today={kstToday()} stuck={notices.length} notices={notices}>
      {children}
    </AppShell>
  );
}
