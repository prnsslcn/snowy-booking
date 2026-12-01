import type { Metadata } from 'next';

import { Pricing1 } from '@/components/admin1/v21/Pricing';
import { requireAdmin } from '@/lib/admin/auth';
import { getPricingData } from '@/lib/admin/config';
import { kstToday } from '@/lib/policy/booking-window';

export const metadata: Metadata = { title: '요금' };
export const dynamic = 'force-dynamic';

/** 요금 — 상품별 금액. 성수기·공휴일 날짜는 운영 설정. */
export default async function Pricing1Page() {
  await requireAdmin(); // 레이아웃 확인은 화면 이동(RSC) 요청에서 건너뛰어질 수 있어 화면마다 다시 확인
  const d = await getPricingData();
  return <Pricing1 products={d.products} peaks={d.peaks} holidays={d.holidays} today={kstToday()} />;
}
