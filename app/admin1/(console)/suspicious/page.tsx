import type { Metadata } from 'next';

import { Suspicious1 } from '@/components/admin1/v21/Suspicious';
import { requireAdmin } from '@/lib/admin/auth';
import { getSuspicious } from '@/lib/admin/suspicious';

export const metadata: Metadata = { title: '의심 예약' };
export const dynamic = 'force-dynamic';

export default async function Suspicious1Page() {
  await requireAdmin(); // 레이아웃 확인은 화면 이동(RSC) 요청에서 건너뛰어질 수 있어 화면마다 다시 확인
  const d = await getSuspicious();
  return <Suspicious1 {...d} />;
}
