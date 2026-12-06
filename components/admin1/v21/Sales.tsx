'use client';

/*
  /admin1 매출 — Dashboard v21 pages/Analytics.jsx 구조:
  KPI 4칸(추세선) → [일별 매출 영역 차트 | 상품별 도넛] → 일별 목록(거래 줄 모양).
  데이터는 기존 /admin/sales 그대로(getSales): 이용일 기준, 확정·입실·퇴실 + 취소 후 남은 금액.
  기간은 '일회성'(EphemeralRange) — 새로고침하면 이번 달.
*/

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { EphemeralRange } from '@/components/admin/EphemeralRange';
import { StatCard } from '@/components/admin1/v21/Bookings';
import { AreaChart, Donut } from '@/components/admin1/v21/Charts';
import { BTN, CARD, CARD_HEAD, CARD_ACTIONS, H3, LIFT, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { compactWon, css, cx, Empty, PageHead, Segmented } from '@/components/admin1/v21/ui';
import { DatePicker } from '@/components/ui/DatePicker';
import type { SalesData } from '@/lib/admin/sales';

type Range = { label: string; from: string; to: string };

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const COLORS = ['var(--color-x-blue)', 'var(--color-x-blue-2)', 'var(--color-x-blue-soft)', 'var(--color-x-faint)'];
const PREVIEW = 7;

const won = (v: number) => `₩${Math.round(v).toLocaleString('ko-KR')}`;
const pctOf = (a: number, b: number) => (b ? (a / b) * 100 : 0);
const pctText = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : '—');
const md = (iso: string) => `${Number(iso.slice(5, 7))}.${Number(iso.slice(8))}`;
const dayKo = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일 (${WEEK[new Date(`${iso}T00:00:00Z`).getUTCDay()]})`;

/** from ~ to 의 모든 날짜(차트 가로축 — 매출 없는 날도 0으로) */
function daysBetween(from: string, to: string) {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}

export function Sales1({ s, presets, tooLong }: { s: SalesData; presets: Range[]; tooLong: boolean }) {
  const router = useRouter();
  const { from, to } = s;
  const [draft, setDraft] = useState({ from, to });
  const [shown, setShown] = useState(`${from}|${to}`);
  if (shown !== `${from}|${to}`) {
    setShown(`${from}|${to}`);
    setDraft({ from, to });
  }
  const go = (f: string, t: string) => router.push(`/admin1/sales?from=${f}&to=${t}`, { scroll: false });
  const preset = presets.find((p) => p.from === from && p.to === to)?.label ?? '';

  // 차트: 상품별 일별 매출(남은 금액 포함)
  const dates = daysBetween(from, to);
  const index = new Map(dates.map((d, k) => [d, k]));
  const types = s.byType.map((t, k) => ({ ...t, color: COLORS[k % COLORS.length] }));
  const perType = new Map(types.map((t) => [t.type, dates.map(() => 0)]));
  for (const r of s.rows) {
    const k = index.get(r.date);
    const arr = perType.get(r.type);
    if (k !== undefined && arr) arr[k] += r.amount;
  }
  const [lines, setLines] = useState<Set<string>>(() => new Set(types.map((t) => t.type)));
  const toggleLine = (id: string) =>
    setLines((cur) => {
      if (cur.has(id) && cur.size === 1) return cur; // 적어도 한 줄은 남김
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const series = types.filter((t) => lines.has(t.type)).map((t) => ({ id: t.type, label: t.name, color: t.color, values: perType.get(t.type) ?? [] }));

  // 추세선(KPI)
  const dailyAmount = dates.map((_, k) => types.reduce((a, t) => a + (perType.get(t.type)?.[k] ?? 0), 0));
  const countMap = new Map(s.byDate.map((d) => [d.date, d.count]));
  const dailyCount = dates.map((d) => countMap.get(d) ?? 0);

  const sold = s.byType.reduce((a, t) => a + t.sold, 0);
  const cap = s.byType.reduce((a, t) => a + t.capacity, 0);

  const [active, setActive] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? s.byDate : s.byDate.slice(0, PREVIEW);
  const reportHref = `/api/admin/report?from=${from}&to=${to}`;

  return (
    <>
      <EphemeralRange deps={`${from}|${to}`} />
      <PageHead title="매출" crumbs={[{ label: '개요', href: '/admin1' }, { label: '매출' }]}>
        <Segmented
          size="sm"
          label="기간"
          items={presets.map((p) => ({ value: p.label, label: p.label }))}
          value={preset}
          onChange={(v) => {
            const p = presets.find((x) => x.label === v);
            if (p) go(p.from, p.to);
          }}
          className="bg-x-soft-2"
        />
        <form
          className="flex flex-wrap items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.from && draft.to) go(draft.from <= draft.to ? draft.from : draft.to, draft.from <= draft.to ? draft.to : draft.from);
          }}
        >
          <div className="w-[168px]">
            <DatePicker value={draft.from} onChange={(v) => setDraft((d) => ({ ...d, from: v }))} aria-label="시작(이용일)" />
          </div>
          <span className="text-x-muted">~</span>
          <div className="w-[168px]">
            <DatePicker value={draft.to} onChange={(v) => setDraft((d) => ({ ...d, to: v }))} aria-label="끝(이용일)" />
          </div>
          <button type="submit" className={cx(BTN.sm, BTN.outline)} disabled={draft.from === from && draft.to === to}>
            조회
          </button>
        </form>
        <a href={reportHref} className={cx(BTN.sm, BTN.solid)}>
          <Icon name="download" size={16} /> 월말보고 엑셀
        </a>
      </PageHead>

      {tooLong && (
        <p role="alert" className="mb-3 rounded-[14px] bg-x-red-bg px-4 py-2.5 text-[13px] text-x-red">
          기간은 400일까지입니다. 이번 달로 보여 드립니다.
        </p>
      )}

      <div key={`${from}|${to}`} className="grid grid-cols-[minmax(0,1fr)] gap-[18px] compact:gap-3.5">
        {/* KPI */}
        <div className="grid grid-cols-4 gap-[18px] compact:gap-3.5 @max-[860px]/main:grid-cols-2 @max-[460px]/main:grid-cols-1">
          <StatCard
            d="0ms"
            icon="trend"
            label="매출"
            value={s.total.amount}
            kind="won"
            note={s.kept.amount ? `취소 후 남은 금액 ${won(s.kept.amount)} 포함` : '토스 결제 · 이용일 기준'}
            spark={dailyAmount}
          />
          <StatCard d="70ms" icon="invoice" label="예약" value={s.total.count} kind="count" note="확정 · 입실 · 퇴실" spark={dailyCount} />
          <StatCard d="140ms" icon="snow" label="점유율" value={pctOf(sold, cap)} kind="pct" note={`${sold.toLocaleString('ko-KR')} / ${cap.toLocaleString('ko-KR')} 유닛 · 일`} />
          <StatCard
            d="210ms"
            icon="trendDown"
            label="취소율"
            value={pctOf(s.cancel.cancelled, s.cancel.base)}
            kind="pct"
            tone="dark"
            note={`${s.cancel.cancelled} / ${s.cancel.base}건 · 결제 후 취소 · 환불`}
          />
        </div>

        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-[18px] compact:gap-3.5 @max-[860px]/main:grid-cols-[minmax(0,1fr)]">
          {/* 일별 매출 차트 */}
          <section className={cx(CARD, LIFT, 'flex flex-col')} style={css({ '--d': '280ms' })}>
            <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
              <div>
                <h3 className={H3}>일별 매출</h3>
                <p className="mt-0.5 text-[13px] text-x-muted">
                  이용일 {md(from)} ~ {md(to)} · 상품별
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {types.map((t) => {
                  const on = lines.has(t.type);
                  return (
                    <button
                      key={t.type}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleLine(t.type)}
                      className={cx(
                        'inline-flex h-[34px] items-center gap-[7px] rounded-full pr-[13px] pl-[11px] text-[13px] font-medium [transition:background_.2s,color_.2s,box-shadow_.2s,transform_.3s_var(--ease-x-spring)] active:[transform:scale(.94)]',
                        on ? 'bg-x-card text-x-ink shadow-[inset_0_0_0_1px_var(--color-x-line),0_6px_14px_-10px_rgba(0,0,0,.35)]' : 'bg-x-soft text-x-muted',
                      )}
                    >
                      <i
                        className={cx('size-2 flex-none rounded-full bg-[var(--c)] [transition:background_.2s,box-shadow_.2s]', !on && 'bg-transparent shadow-[inset_0_0_0_1.5px_var(--c)]')}
                        style={css({ '--c': t.color })}
                      />
                      {t.name}
                    </button>
                  );
                })}
              </div>
            </header>
            <div className={cx('flex flex-1 flex-col', RV)} style={css({ '--i': 1 })}>
              <AreaChart labels={dates.map(md)} tips={dates.map(dayKo)} series={series} height={270} axis={(v) => `₩${compactWon(v)}`} format={won} />
            </div>
          </section>

          {/* 상품별 도넛 */}
          <section className={cx(CARD, LIFT)} style={css({ '--d': '350ms' })}>
            <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
              <div>
                <h3 className={H3}>상품별</h3>
                <p className="mt-0.5 text-[13px] text-x-muted">매출 · 건수 · 점유율</p>
              </div>
            </header>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-[22px] gap-y-[18px]">
              <div className={RV} style={css({ '--i': 1 })}>
                <Donut items={types.map((t) => ({ name: t.name, value: t.amount, color: t.color }))} active={active} onActive={setActive} label="매출" format={(v) => `₩${compactWon(v)}`} />
              </div>
              <ul className="grid flex-[1_1_210px] gap-0.5">
                {types.map((t, k) => (
                  <li
                    key={t.type}
                    className={cx(
                      'grid cursor-default grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-xl px-2.5 py-[7px] text-[13.5px] [transition:background_.2s]',
                      active === t.name && 'bg-x-soft',
                      RV,
                    )}
                    style={css({ '--i': k + 2 })}
                    onPointerEnter={() => setActive(t.name)}
                    onPointerLeave={() => setActive(null)}
                  >
                    <i className="size-2 rounded-full bg-[var(--c)]" style={css({ '--c': t.color })} />
                    <span className="truncate">{t.name}</span>
                    <b className="font-semibold tabular-nums">{won(t.amount)}</b>
                    <em className="col-start-2 col-end-4 text-xs text-x-muted not-italic tabular-nums">
                      {t.count}건 · 점유 {pctText(t.sold, t.capacity)} · {Math.round(pctOf(t.amount, s.total.amount))}%
                    </em>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        {/* 일별 목록 */}
        <section className={CARD} style={css({ '--d': '420ms' })}>
          <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
            <div>
              <h3 className={H3}>일별 내역</h3>
              <p className="mt-0.5 text-[13px] text-x-muted">최근 이용일부터 · {s.byDate.length}일</p>
            </div>
            <div className={CARD_ACTIONS}>
              <a href={reportHref} className={cx(BTN.sm, BTN.outline)}>
                <Icon name="download" size={16} /> 엑셀
              </a>
            </div>
          </header>

          {s.byDate.length ? (
            <ul className="mt-3 grid gap-0.5">
              {visible.map((d, k) => (
                <li key={d.date} className={RV} style={css({ '--i': Math.min(k, 8) + 1 })}>
                  <Link
                    href={`/admin1/board?date=${d.date}`}
                    className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-2xl p-2.5 [transition:background_.2s] hover:bg-x-soft"
                  >
                    <span className="grid size-[42px] place-items-center rounded-[14px] bg-x-blue-bg text-x-blue [transition:background_.2s,transform_.4s_var(--ease-x-spring)] group-hover:bg-white group-hover:[transform:scale(1.06)]">
                      <Icon name="calendar" size={18} />
                    </span>
                    <span className="grid min-w-0">
                      <strong className="truncate text-[14.5px] font-medium">{dayKo(d.date)}</strong>
                      <span className="truncate text-[12.5px] text-x-muted">예약 {d.count}건</span>
                    </span>
                    <strong className="min-w-[104px] text-right text-[14.5px] font-semibold tabular-nums">{won(d.amount)}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="chart" title="이 기간 매출이 없습니다" />
          )}

          {s.byDate.length > PREVIEW && (
            <button type="button" className={cx(BTN.sm, BTN.soft, 'mx-auto mt-3.5 flex')} onClick={() => setShowAll((v) => !v)}>
              {showAll ? '접기' : `${s.byDate.length}일 모두 보기`}
              <Icon name={showAll ? 'chevronUp' : 'chevronDown'} size={15} />
            </button>
          )}
          <p className="mt-3 px-1 text-xs leading-relaxed text-x-muted">
            점유율은 현재 운영 중인 유닛 수 기준(휴무일 · 점검 유닛 제외). 1일 전 · 당일 취소로 돌려주지 않은 금액은 매출에 넣고 건수 · 점유에서는 뺍니다.
          </p>
        </section>
      </div>
    </>
  );
}
