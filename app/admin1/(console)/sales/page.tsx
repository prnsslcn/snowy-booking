import type { Metadata } from 'next';

import { Sales1 } from '@/components/admin1/v21/Sales';
import { requireAdmin } from '@/lib/admin/auth';
import { getSales, getSeasonRange, salesRanges } from '@/lib/admin/sales';

export const metadata: Metadata = { title: '매출' };
export const dynamic = 'force-dynamic';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function Sales1Page({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAdmin(); // 레이아웃 확인은 화면 이동(RSC) 요청에서 건너뛰어질 수 있어 화면마다 다시 확인
  const r = salesRanges();
  const [sp, season] = await Promise.all([searchParams, getSeasonRange()]);
  let from = sp.from && DATE.test(sp.from) ? sp.from : r.thisMonth.from;
  let to = sp.to && DATE.test(sp.to) ? sp.to : r.thisMonth.to;
  if (to < from) [from, to] = [to, from];
  const tooLong = (Date.parse(to) - Date.parse(from)) / 86400000 > 400;
  if (tooLong) ({ from, to } = r.thisMonth);
  const presets = [
    { label: '오늘', from: r.today, to: r.today },
    { label: '최근 7일', ...r.last7 },
    { label: '이번 달', ...r.thisMonth },
    { label: '지난 달', ...r.lastMonth },
    // 전체 기간 = 이번 시즌(11월 1일 초기화) 첫 매출 이용일 ~ 시즌 끝
    ...(season ? [{ label: '전체 기간', ...season }] : []),
  ];
  return <Sales1 s={await getSales(from, to)} presets={presets} tooLong={tooLong} />;
}
