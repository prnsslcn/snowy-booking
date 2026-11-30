import type { Metadata } from 'next';

import { Dashboard1 } from '@/components/admin1/v21/Dashboard';
import { requireAdmin } from '@/lib/admin/auth';
import { getDashboard1 } from '@/lib/admin/dashboard1';

export const metadata: Metadata = { title: '대시보드' };
export const dynamic = 'force-dynamic';

export default async function Dashboard1Page() {
  await requireAdmin(); // 레이아웃 확인은 화면 이동(RSC) 요청에서 건너뛰어질 수 있어 화면마다 다시 확인
  return <Dashboard1 data={await getDashboard1()} />;
}
