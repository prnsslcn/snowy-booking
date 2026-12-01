'use client';

/*
  /admin1 대시보드 — Dashboard v21 pages/Dashboard.jsx 와 위젯 6개를 그대로 옮기고 데이터만 스노위 것으로.
  모양은 레퍼런스 dashboard.css 를 규칙마다 Tailwind 클래스로 옮긴 것(키프레임은 app/admin1/admin1.css).
    ExpenseBreakdown → 점유 점 격자(상품 × 날짜, 이번 7일/다음 7일)
    ClassCard        → 오늘 현장(입실·도착 대기) + 현장 배정
    ReceivedCard     → 매출(이번 달 / 오늘 이용 / 앞으로 7일 — 꺾쇠로 넘김)
    ReportCard       → 월말 보고서(엑셀)
    IncomeSources    → 앞으로 7일 상품별 예약 금액(빗금 막대)
    BalanceGauge     → 점유율 게이지(오늘 / 내일 / 7일)
*/

import Link from 'next/link';
import { useState } from 'react';

import { useApp } from '@/components/admin1/v21/AppShell';
import { BIG, BTN, CARD, CARD_ACTIONS, CARD_HEAD, CHIP, CIRCLE, DOT, H3, LIFT, POP_H4, RV, TIP } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { Checkbox, compactWon, CountUp, css, cx, Dropdown, full, Menu, PageHead, Popover, useToggle } from '@/components/admin1/v21/ui';
import type { Dashboard1Data, WeekCell } from '@/lib/admin/dashboard1';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}`;
const wd = (iso: string) => WEEK[new Date(`${iso}T00:00:00Z`).getUTCDay()];

/* 상품별 색 — 레퍼런스 막대 스타일(solid · navy · blue · light) */
const STYLE: Record<string, { bar: keyof typeof BAR; color: string }> = {
  cabana: { bar: 'blue', color: 'var(--color-x-blue)' },
  caravan: { bar: 'navy', color: 'var(--color-x-navy)' },
  caravan_group: { bar: 'solid', color: 'var(--color-x-solid)' },
};

/* ───────── 점유 점 격자 (ExpenseBreakdown) ───────── */
const LEGEND = [
  { code: 's', label: '매진', color: 'var(--color-x-solid)' },
  { code: 'l', label: '80% 이상', color: 'var(--color-x-navy)' },
  { code: 'm', label: '50% 이상', color: 'var(--color-x-blue)' },
  { code: 'mh', label: '50% 미만', color: 'var(--color-x-blue-soft)' },
];

/** 점 모양 — 레퍼런스 .exp-dot.is-* (빗금은 9px 바둑판 줄무늬) */
const DOT_LEVEL: Record<string, string> = {
  n: 'bg-x-dot hover:shadow-[inset_0_0_0_1.5px_var(--color-x-faint)]',
  s: 'bg-x-solid',
  m: 'bg-x-blue',
  l: '[background-color:var(--color-x-navy)] [background-image:linear-gradient(135deg,rgba(255,255,255,.14)_25%,transparent_25%_50%,rgba(255,255,255,.14)_50%_75%,transparent_75%)] bg-[length:9px_9px]',
  mh: '[background-color:var(--color-x-blue-soft)] [background-image:linear-gradient(135deg,rgba(255,255,255,.22)_25%,transparent_25%_50%,rgba(255,255,255,.22)_50%_75%,transparent_75%)] bg-[length:9px_9px]',
};

function level(c: WeekCell): string {
  if (c.dayStatus !== 'open' && c.dayStatus !== 'sold_out') return 'n';
  if (!c.total) return 'n';
  const r = c.sold / c.total;
  if (r >= 1) return 's';
  if (r >= 0.8) return 'l';
  if (r >= 0.5) return 'm';
  if (r > 0) return 'mh';
  return 'n';
}
const CLOSED: Record<string, string> = { closed: '휴장', locked: '예약 잠금', out_of_season: '시즌 외', business_closed: '영업 종료', none: '운영 안 함' };

const EXP_ROW =
  'grid grid-cols-[86px_repeat(7,minmax(0,1fr))] items-center gap-1.5 @max-[560px]/main:grid-cols-[70px_repeat(7,minmax(0,1fr))] @max-[560px]/main:gap-1 fit:@max-[900px]/main:grid-cols-[70px_repeat(7,minmax(0,1fr))] fit:@max-[900px]/main:gap-1';

function OccupancyBreakdown({ d, data, hidden }: { d: string; data: Dashboard1Data; hidden: Set<string> }) {
  const [range, setRange] = useState<'this' | 'next'>('this');
  const from = range === 'this' ? 0 : 7;
  const days = data.days.slice(from, from + 7);
  const rows = data.grid.filter((g) => !hidden.has(g.type));
  const sold = rows.reduce((a, g) => a + g.cells.slice(from, from + 7).reduce((b, c) => b + (level(c) === 'n' ? 0 : c.sold), 0), 0);

  return (
    <section className={cx(CARD, LIFT, 'flex flex-col gap-2.5')} style={css({ '--d': d })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <h3 className={H3}>예약 점유</h3>
        <div className={CARD_ACTIONS}>
          <Dropdown
            value={range}
            options={[
              { value: 'this', label: '이번 7일' },
              { value: 'next', label: '다음 7일' },
            ]}
            onChange={setRange}
            label="기간"
          />
          <Link href="/admin1/calendar" className={cx(CIRCLE.base, CIRCLE.go)} aria-label="운영 달력">
            <Icon name="arrowUpRight" size={19} />
          </Link>
        </div>
      </header>

      <div className={cx('mt-0.5 flex flex-wrap items-center justify-between gap-2', RV)} style={css({ '--i': 1 })}>
        <strong className={cx(BIG, 'fit:text-[min(36px,4.1vh)]')}>
          <CountUp key={range} value={sold} />
          <span className="ml-1.5 text-[0.45em] tracking-normal text-x-muted">동·대 판매</span>
        </strong>
        <ul className="grid grid-cols-[auto_auto] gap-x-[22px] gap-y-1.5 text-[11px] text-x-muted fit:@max-[900px]/main:gap-x-3 fit:@max-[900px]/main:gap-y-1">
          {LEGEND.map((l) => (
            <li key={l.code} className="flex items-center gap-1.5">
              <i className={cx(DOT, 'size-2')} style={css({ '--c': l.color })} />
              {l.label}
            </li>
          ))}
        </ul>
      </div>

      <div key={range} className="mt-auto grid gap-1.5 fit:gap-[min(6px,0.6vh)]" role="table" aria-label="상품·날짜별 점유">
        {rows.map((g, r) => (
          <div key={g.type} className={EXP_ROW} role="row">
            <span
              className="text-sm text-x-faint animate-x-fade-in [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+360ms)] @max-[560px]/main:text-[12.5px] fit:@max-[900px]/main:text-[12.5px]"
              role="rowheader"
            >
              {g.name}
            </span>
            {g.cells.slice(from, from + 7).map((c, k) => {
              const lv = level(c);
              const tip = `${md(days[k])} (${wd(days[k])}) · ${lv === 'n' && c.dayStatus !== 'open' && c.dayStatus !== 'sold_out' ? (CLOSED[c.dayStatus] ?? '운영 안 함') : `${c.sold} / ${c.total}`}`;
              return (
                <span
                  key={days[k]}
                  role="cell"
                  className={cx(
                    TIP,
                    'aspect-square w-full max-w-[36px] cursor-default justify-self-center rounded-full [transition:transform_.35s_var(--ease-x-spring),box-shadow_.3s] animate-x-dot-in [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+380ms+var(--w)*45ms)] settled:[animation-delay:calc(var(--w)*30ms)] hover:[transform:scale(1.14)] compact:max-w-[38px] fit:max-w-[min(36px,4.3vh)]',
                    lv !== 'n' && 'hover:shadow-[0_8px_16px_-8px_rgba(20,30,70,.55)]',
                    DOT_LEVEL[lv],
                  )}
                  style={css({ '--w': r + k })}
                  data-tip={tip}
                  aria-label={`${g.name}, ${tip}`}
                />
              );
            })}
          </div>
        ))}
        {rows.length === 0 && <p className="py-[30px] text-center text-[13.5px] text-x-muted">모든 상품을 숨겼습니다.</p>}
        <div className={EXP_ROW} aria-hidden="true">
          <span />
          {days.map((day, k) => (
            <span key={day} className="text-center text-[13px] text-x-faint">
              {range === 'this' && k === 0 ? '오늘' : wd(day)}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────── 오늘 현장 (ClassCard) ───────── */
function OnSiteCard({ d, seated, waiting, total }: { d: string; seated: number; waiting: number; total: number }) {
  return (
    <section
      className={cx(
        CARD,
        "isolate flex min-h-[125px] flex-col justify-between gap-3 overflow-hidden bg-[#0b1624] px-5 py-4 text-white compact:min-h-[150px] fit:min-h-0",
        // 빛 아래로 흐르는 옅은 격자
        "before:absolute before:inset-0 before:-z-[2] before:bg-[linear-gradient(rgba(255,255,255,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.045)_1px,transparent_1px)] before:bg-[length:28px_28px] before:[mask-image:linear-gradient(100deg,transparent_30%,#000_85%)] before:animate-x-grid-drift before:content-['']",
      )}
      style={css({ '--d': d })}
    >
      <h3 className={cx('text-[26px] leading-[1.28] font-normal tracking-[-0.02em] text-white/[.86] @max-[560px]/main:text-[22px] short:text-[22px] [&_b]:font-semibold [&_b]:text-white', RV)} style={css({ '--i': 0 })}>
        오늘 <b>입실 {seated}</b>
        <br />
        <b>도착 대기 {waiting}</b>
      </h3>
      <div className={cx('flex flex-wrap items-end justify-between gap-3', RV)} style={css({ '--i': 1 })}>
        <span className="inline-flex items-center gap-2 pb-1.5 text-sm text-white/[.82]">
          <span className={cx(CHIP.base, 'h-6 bg-[#b9f5cf] font-semibold text-[#0d7a3c]')}>{total}건</span>
          오늘 이용 예약
        </span>
        <span className="inline-flex gap-1">
          <Link href="/admin1/board" className={cx(BTN.base, BTN.blue, BTN.shine, 'h-10 px-5 text-[14.5px]')}>
            현장 배정
          </Link>
          <Link href="/admin1/board" className={cx(CIRCLE.base, CIRCLE.blue, CIRCLE.go, 'size-10')} aria-label="현장 배정 열기">
            <Icon name="arrowUpRight" size={19} />
          </Link>
        </span>
      </div>
    </section>
  );
}

/* ───────── 매출 (ReceivedCard) ───────── */
function RevenueCard({ d, items }: { d: string; items: { label: string; value: number; note: string }[] }) {
  const [k, setK] = useState(0);
  const item = items[k];
  const step = (n: number) => setK((cur) => (cur + n + items.length) % items.length);
  const [first, ...rest] = item.label.split(' ');

  return (
    <section className={cx(CARD, LIFT, '@container flex min-h-[150px] flex-col justify-between gap-2 compact:min-h-[180px] fit:min-h-0 short:gap-1')} style={css({ '--d': d })}>
      <div className={cx('flex items-center gap-3.5', RV)} style={css({ '--i': 0 })}>
        <button type="button" className={cx(CIRCLE.base, CIRCLE.sm, 'short:size-8')} onClick={() => step(1)} aria-label="다음 기간">
          <Icon name="chevronDown" size={18} />
        </button>
        <span key={k} className="text-[14.5px] leading-[1.25] text-x-muted [animation:x-rise_.45s_var(--ease-x)_both]">
          {first}
          <br />
          {rest.join(' ')}
        </span>
      </div>
      <strong className={cx(BIG, 'text-[min(36px,15.5cqi)] compact:text-[min(30px,15.5cqi)]', RV)} style={css({ '--i': 1 })}>
        ₩ <CountUp value={item.value} />
      </strong>
      <div className={cx('flex items-center justify-between', RV)} style={css({ '--i': 2 })}>
        <span className="inline-flex items-center gap-[7px] text-[17px] font-medium short:text-[15px]">
          {item.note}
          <span className="grid size-[19px] place-items-center rounded-full text-x-green shadow-[inset_0_0_0_1.2px_currentColor] animate-x-bob">
            <Icon name="arrowUpRight" size={11} stroke={2.2} />
          </span>
        </span>
        <button type="button" className={cx(CIRCLE.base, CIRCLE.sm, '[&_svg]:[transform:rotate(180deg)] short:size-8')} onClick={() => step(-1)} aria-label="이전 기간">
          <Icon name="chevronDown" size={18} />
        </button>
      </div>
    </section>
  );
}

/* ───────── 월말 보고서 (ReportCard) ───────── */
const RING =
  "before:absolute before:right-[-90px] before:bottom-[-90px] before:-z-[1] before:size-[220px] before:rounded-full before:border before:border-white/[.08] before:animate-x-ripple before:content-[''] after:absolute after:right-[-90px] after:bottom-[-90px] after:-z-[1] after:size-[220px] after:rounded-full after:border after:border-white/[.08] after:animate-x-ripple after:[animation-delay:2.4s] after:content-['']";

function ReportCard({ d, href, month }: { d: string; href: string; month: number }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) {
    return (
      <button
        type="button"
        className={cx(
          CARD,
          'grid min-h-[202px] place-content-center justify-items-center gap-2 border-[1.5px] border-dashed border-x-faint bg-transparent text-[13.5px] font-medium text-x-muted [transition:color_.2s,border-color_.2s,background_.2s] hover:border-x-ink hover:bg-white/50 hover:text-x-ink compact:min-h-[180px] fit:min-h-0',
        )}
        style={css({ '--d': '0ms' })}
        onClick={() => setHidden(false)}
      >
        <Icon name="plus" size={18} />
        보고서 카드 다시 보기
      </button>
    );
  }
  return (
    <section className={cx(CARD, RING, 'isolate flex min-h-[150px] flex-col justify-between gap-3 overflow-hidden bg-[#070f19] text-white compact:min-h-[180px] fit:min-h-0 short:gap-1.5')} style={css({ '--d': d })}>
      <div className={cx('flex items-center justify-between', RV)} style={css({ '--i': 0 })}>
        <button
          type="button"
          className={cx(CIRCLE.base, 'bg-white/[.16] text-white shadow-none hover:bg-white/[.26] [&_svg]:[transition:transform_.4s_var(--ease-x-spring)] hover:[&_svg]:[transform:rotate(90deg)]')}
          onClick={() => setHidden(true)}
          aria-label="보고서 카드 숨기기"
        >
          <Icon name="x" size={18} />
        </button>
        <span className="inline-flex gap-1">
          <a href={href} className={cx(CIRCLE.base, CIRCLE.white, TIP, 'hover:bg-[#e8e8e8]')} aria-label="이번 달 보고서 내려받기" data-tip="엑셀 내려받기">
            <Icon name="doc" size={18} />
          </a>
          <Link href="/admin1/sales" className={cx(CIRCLE.base, CIRCLE.white, CIRCLE.go, 'hover:bg-[#e8e8e8]')} aria-label="매출 화면">
            <Icon name="arrowUpRight" size={18} />
          </Link>
        </span>
      </div>
      <div className={RV} style={css({ '--i': 1 })}>
        <span className="inline-block rounded-full bg-white/[.13] px-[11px] py-[5px] text-[11.5px] text-white/[.72] short:px-2.5 short:py-[3px]">{month}월 · 엑셀로 내려받기</span>
        <h3 className="mt-3 text-[26px] font-medium tracking-[-0.02em] short:mt-1.5 short:text-[22px]">월말 보고서</h3>
      </div>
    </section>
  );
}

/* ───────── 앞으로 7일 예약 금액 (IncomeSources) ───────── */
/** 막대 색·빗금 — 레퍼런스 .ibar.is-* */
const BAR = {
  solid: '[--c:var(--color-x-solid)] [--stripe:rgba(255,255,255,.07)]',
  navy: '[--c:var(--color-x-navy)] [--stripe:rgba(255,255,255,.12)]',
  blue: '[--c:var(--color-x-blue)] [--stripe:rgba(255,255,255,.17)]',
  light: '[--c:var(--color-x-blue-soft)] [--stripe:rgba(255,255,255,.32)]',
};

function NextSevenCard({ d, data, reportHref }: { d: string; data: Dashboard1Data; reportHref: string }) {
  const [metric, setMetric] = useState<'amount' | 'count'>('amount');
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const sources = useToggle();
  const more = useToggle();
  const val = (b: Dashboard1Data['next7']['byType'][number]) => (metric === 'amount' ? b.amount : b.count);
  // 레퍼런스처럼 큰 막대가 뒤쪽에(앞쪽 위의 점유율 숫자와 겹치지 않게) — 작은 것부터
  const bars = [...data.next7.byType].sort((a, b) => val(a) - val(b));
  const shown = bars.filter((b) => !hidden.has(b.type));
  const max = Math.max(1, ...bars.map(val));
  const top = shown.reduce<(typeof bars)[number] | null>((a, b) => (val(b) > (a ? val(a) : 0) ? b : a), null);
  const sold = bars.reduce((a, b) => a + b.sold, 0);
  const cap = bars.reduce((a, b) => a + b.capacity, 0);
  const occ = cap ? (sold / cap) * 100 : 0;
  const total = metric === 'amount' ? data.next7.amount : data.next7.count;
  const fmt = (v: number) => (metric === 'amount' ? compactWon(v) : `${full(v)}건`);

  const toggleSource = (id: string) =>
    setHidden((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className={cx(CARD, LIFT, 'flex flex-col gap-2.5')} style={css({ '--d': d })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <h3 className={H3}>앞으로 7일 예약</h3>
        <div className={CARD_ACTIONS}>
          <Dropdown
            value={metric}
            options={[
              { value: 'amount', label: '금액 기준' },
              { value: 'count', label: '건수 기준' },
            ]}
            onChange={setMetric}
            label="기준"
          />
          <div className="relative">
            <button type="button" className={cx(BTN.sm, BTN.outline, sources.open && BTN.open)} onClick={sources.toggle} aria-expanded={sources.open}>
              {hidden.size ? `${bars.length - hidden.size}개 상품` : '모든 상품'}
            </button>
            <Popover open={sources.open} onClose={sources.close} className="grid gap-2.5 p-3.5">
              <h4 className={POP_H4}>보일 상품</h4>
              {data.next7.byType.map((s) => (
                <Checkbox key={s.type} checked={!hidden.has(s.type)} onChange={() => toggleSource(s.type)}>
                  <i className={DOT} style={css({ '--c': STYLE[s.type]?.color ?? 'var(--color-x-blue-soft)' })} />
                  {s.name}
                </Checkbox>
              ))}
            </Popover>
          </div>
          <div className="relative">
            <button type="button" className={cx(CIRCLE.base, CIRCLE.sm, more.open && CIRCLE.open)} onClick={more.toggle} aria-label="더 보기">
              <Icon name="more" size={18} />
            </button>
            <Popover open={more.open} onClose={more.close}>
              <Menu
                onDone={more.close}
                items={[
                  { label: '이번 달 보고서(엑셀)', icon: 'download', href: reportHref, external: true },
                  { label: '예약 목록', icon: 'statement', href: '/admin1/bookings' },
                  { label: '매출 화면', icon: 'chart', href: '/admin1/sales' },
                ]}
              />
            </Popover>
          </div>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-[minmax(170px,.75fr)_minmax(0,1.6fr)] gap-4 fit:min-h-0 @max-[560px]/main:grid-cols-1">
        <div className="flex flex-col items-start gap-2 pt-1">
          <span className={cx(CHIP.solid, 'h-[34px] px-3.5 text-[13px] short:h-7', RV)} style={css({ '--i': 1 })}>
            7 Days
          </span>
          <strong className={cx(BIG, 'fit:text-[min(36px,4.1vh)]', RV)} style={css({ '--i': 2 })}>
            {metric === 'amount' && '₩ '}
            <CountUp key={metric} value={total} format={fmt} />
          </strong>
          <p className={cx('text-[15px] leading-[1.45] text-x-muted short:text-[13.5px]', RV)} style={css({ '--i': 3 })}>
            오늘부터 7일
            <br />
            이용일 기준 {data.next7.count}건
          </p>
          <ul className={cx('mt-auto grid grid-cols-[auto_auto] gap-x-[26px] gap-y-2 text-[11.5px] text-x-muted @max-[560px]/main:mt-1', RV)} style={css({ '--i': 4 })}>
            {data.next7.byType.map((s) => (
              <li key={s.type} className={cx('flex items-center gap-1.5 [transition:opacity_.3s]', hidden.has(s.type) && 'line-through opacity-35')}>
                <i className={DOT} style={css({ '--c': STYLE[s.type]?.color ?? 'var(--color-x-blue-soft)' })} />
                {s.name}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative min-h-[200px] compact:min-h-[232px] fit:min-h-0 @max-[560px]/main:min-h-[250px]">
          <div className={cx('pointer-events-none absolute top-2 left-0 z-[2] grid gap-1', RV)} style={css({ '--i': 2 })}>
            <strong className="text-[40px] leading-none font-medium tracking-[-0.035em] text-x-blue @max-[560px]/main:text-[32px]">
              <CountUp value={occ} format={(v) => `${v.toFixed(1).replace('.', ',')}%`} />
            </strong>
            <span className="text-sm text-x-muted">앞으로 7일 점유율</span>
          </div>
          <div key={metric} className="absolute inset-0 grid gap-3.5 @max-[400px]/main:gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(bars.length, 1)}, minmax(0, 1fr))` }}>
            {bars.map((b, k) => {
              const isTop = b === top && val(b) > 0;
              const off = hidden.has(b.type);
              return (
                <div key={b.type} className="flex min-w-0 items-end">
                  <div
                    className={cx(
                      'relative h-[calc(var(--h)*var(--on,1))] w-full rounded-[22px] [background-color:var(--c)] [background-image:linear-gradient(135deg,var(--stripe)_25%,transparent_25%_50%,var(--stripe)_50%_75%,transparent_75%)] bg-[length:14px_14px] @max-[400px]/main:rounded-2xl',
                      '[transition:height_.7s_var(--ease-x),opacity_.4s,transform_.4s_var(--ease-x-spring),filter_.3s] hover:brightness-[1.08] hover:[transform:translateY(-4px)]',
                      '[animation:x-bar-up_1.1s_var(--ease-x)_both,x-stripe-slide_2.6s_linear_infinite] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+420ms+var(--k)*110ms),0ms] settled:[animation-delay:calc(var(--k)*70ms),0ms]',
                      BAR[STYLE[b.type]?.bar ?? 'light'],
                      off && '[--on:0] opacity-0',
                    )}
                    style={css({ '--h': `${Math.max(val(b) / max, 0.08) * 100}%`, '--k': k })}
                    aria-label={`${b.name}: ${fmt(val(b))}`}
                    aria-hidden={off || undefined}
                  >
                    {isTop && (
                      <i
                        className="absolute top-[18px] -left-1.5 z-[1] size-[15px] rounded-full border-[3px] border-x-blue bg-white [animation:x-pop-in_.5s_var(--ease-x-spring)_both] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+1300ms)] settled:[animation-delay:600ms] before:absolute before:top-1/2 before:right-[calc(100%+3px)] before:w-16 before:origin-right before:border-t-2 before:border-dotted before:border-x-faint before:[mask-image:linear-gradient(90deg,transparent,#000_60%)] before:animate-x-lead before:[animation-delay:inherit] before:content-['']"
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={cx(
                        'absolute top-2.5 left-1/2 inline-flex h-[30px] -translate-x-1/2 items-center gap-1 rounded-full px-[11px] text-[13px] font-semibold whitespace-nowrap [animation:x-pop-in_.5s_var(--ease-x-spring)_both] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+1150ms+var(--k)*110ms)] settled:[animation-delay:calc(500ms+var(--k)*70ms)] @max-[400px]/main:px-[7px] @max-[400px]/main:text-[11.5px]',
                        isTop ? 'bg-x-solid text-white' : 'bg-white text-x-ink',
                      )}
                    >
                      <Icon name={val(b) > 0 ? 'arrowUpRight' : 'arrowDownLeft'} size={12} stroke={2.2} />
                      {fmt(val(b))}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── 점유율 게이지 (BalanceGauge) ───────── */
const TICKS = 26;
const FROM = [31, 68, 105]; // #1f4469
const TO = [169, 194, 220]; // #a9c2dc
const shade = (t: number) => `rgb(${FROM.map((c, i) => Math.round(c + (TO[i] - c) * t)).join(' ')})`;

function OccupancyGauge({ d, modes, upcoming7, occ7 }: { d: string; modes: { id: string; label: string; color: string; value: number; note: string }[]; upcoming7: number; occ7: number }) {
  const [mode, setMode] = useState(modes[0].id);
  const m = modes.find((x) => x.id === mode) ?? modes[0];
  const lit = Math.round((Math.min(100, Math.max(0, m.value)) / 100) * TICKS);

  return (
    <section className={cx(CARD, LIFT, 'flex flex-col gap-3.5 short:gap-2')} style={css({ '--d': d })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <h3 className={H3}>점유율</h3>
        <Link href="/admin1/board" className={cx(CIRCLE.base, CIRCLE.go)} aria-label="현장 배정">
          <Icon name="arrowUpRight" size={19} />
        </Link>
      </header>

      <div className={cx('grid grid-cols-[1fr_auto] gap-x-2 gap-y-1', RV)} style={css({ '--i': 1 })} role="tablist" aria-label="게이지 보기">
        {modes.map((x, i) => {
          const on = mode === x.id;
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={cx(
                'inline-flex items-center gap-2 justify-self-start rounded-full py-1 pr-2.5 pl-[5px] text-[13.5px] [transition:background_.25s,color_.25s] hover:text-x-ink short:py-0.5',
                on ? 'bg-x-soft text-x-ink' : 'text-x-muted',
                i === 2 && 'col-start-2 row-start-1 justify-self-end',
              )}
              onClick={() => setMode(x.id)}
            >
              <i className={cx(DOT, 'size-3 [transition:transform_.35s_var(--ease-x-spring)]', on && '[transform:scale(1.2)]')} style={css({ '--c': x.color })} />
              {x.label}
            </button>
          );
        })}
      </div>

      <div className={cx('relative mt-auto @max-[780px]/main:mx-auto @max-[780px]/main:w-[min(100%,340px)]', RV)} style={css({ '--i': 2 })}>
        <svg key={mode} viewBox="0 0 220 120" className="block h-auto max-h-[155px] w-full overflow-visible fit:max-h-[min(155px,17vh)] short:max-h-[min(155px,12.5vh)]" aria-hidden="true">
          {Array.from({ length: TICKS }, (_, k) => {
            const a = Math.PI - (k / (TICKS - 1)) * Math.PI;
            const x = 110 + Math.cos(a) * 88;
            const y = 108 - Math.sin(a) * 88;
            const on = k < lit;
            const deg = 90 - (a * 180) / Math.PI;
            return (
              <g key={k} transform={`rotate(${deg} ${x} ${y})`}>
                <rect
                  className="origin-center fill-x-soft-2 [transform-box:fill-box] [transition:fill_.4s] animate-x-tick-in [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+420ms+var(--k)*32ms)] settled:[animation-delay:calc(var(--k)*20ms)]"
                  x={x - 5}
                  y={y - 15}
                  width="10"
                  height="30"
                  rx="5"
                  style={css({ '--k': k, ...(on ? { fill: shade(k / Math.max(lit - 1, 1)) } : {}) })}
                />
              </g>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute right-0 bottom-0.5 left-0 grid justify-items-center">
          <strong className="text-[30px] leading-[1.1] font-semibold tracking-[-0.035em]">
            <CountUp key={mode} value={m.value} format={(v) => `${Math.round(v)}%`} />
          </strong>
          <span className="text-[12.5px] text-x-muted">{m.note}</span>
        </div>
      </div>

      <p className={cx('flex items-center justify-between gap-2 rounded-full py-[5px] pr-[5px] pl-3.5 text-[11.5px] text-x-muted shadow-[inset_0_0_0_1px_var(--color-x-line)] short:py-[3px]', RV)} style={css({ '--i': 3 })}>
        7일 안 확정 예약 {upcoming7}건
        <span className={cx(CHIP.blue, 'h-[22px] text-[11px]')}>{Math.round(occ7)}%</span>
      </p>
    </section>
  );
}

/* ───────── 화면 ───────── */
const VIEWS = [
  { value: 'default', label: '기본 보기' },
  { value: 'compact', label: '촘촘한 보기' },
  { value: 'focus', label: '집중 보기' },
] as const;

/** 대시보드 칸 — 레퍼런스 .dash · .dash-row · .dash-stack · .dash-pair */
const GRID = 'grid gap-3 compact:gap-3.5 fit:min-h-0';

export function Dashboard1({ data }: { data: Dashboard1Data }) {
  const { prefs, setPrefs } = useApp();
  const filter = useToggle();
  const [hiddenTypes, setHiddenTypes] = useState<Set<string>>(() => new Set());

  const totalUnits = data.occupancy.reduce((s, o) => s + o.total, 0);
  const totalSold = data.occupancy.reduce((s, o) => s + o.sold, 0);
  const seated = data.todayBookings.filter((b) => b.status === 'checked_in' || b.status === 'checked_out').length;
  const waiting = data.todayBookings.filter((b) => b.status === 'confirmed').length;
  const [yy, mm] = data.today.split('-').map(Number);
  const monthTo = `${data.today.slice(0, 7)}-${String(new Date(Date.UTC(yy, mm, 0)).getUTCDate()).padStart(2, '0')}`;
  const reportHref = `/api/admin/report?from=${data.today.slice(0, 7)}-01&to=${monthTo}`;
  const sold7 = data.next7.byType.reduce((a, b) => a + b.sold, 0);
  const cap7 = data.next7.byType.reduce((a, b) => a + b.capacity, 0);
  const occ7 = cap7 ? (sold7 / cap7) * 100 : 0;
  const pct = (s: number, t: number) => (t ? (s / t) * 100 : 0);

  const toggleType = (t: string) =>
    setHiddenTypes((s) => {
      const next = new Set(s);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });

  return (
    <>
      <PageHead title="운영 현황" crumbs={[{ label: '개요' }, { label: '오늘' }]}>
        <Dropdown split value={prefs.density} options={[...VIEWS]} onChange={(density) => setPrefs({ density })} label="보기 바꾸기" />
        <div className="inline-flex items-center gap-1.5">
          <a href={reportHref} className={cx(BTN.sm, BTN.outline, BTN.inDrop)}>
            보고서
          </a>
          <a href={reportHref} className={CIRCLE.base} aria-label="이번 달 보고서 내려받기">
            <Icon name="share" size={18} />
          </a>
        </div>
        <div className="relative inline-flex items-center gap-1.5">
          <button type="button" className={cx(BTN.sm, BTN.outline, BTN.inDrop, filter.open && BTN.open)} onClick={filter.toggle} aria-expanded={filter.open}>
            상품
            {hiddenTypes.size > 0 && <span className={CHIP.blue}>{data.grid.length - hiddenTypes.size}</span>}
          </button>
          <button type="button" className={cx(CIRCLE.base, filter.open && CIRCLE.open)} onClick={filter.toggle} aria-label="상품 거르기">
            <Icon name="filter" size={18} />
          </button>
          <Popover open={filter.open} onClose={filter.close} className="grid gap-2.5 p-3.5">
            <h4 className={POP_H4}>점유에 보일 상품</h4>
            {data.grid.map((g) => (
              <Checkbox key={g.type} checked={!hiddenTypes.has(g.type)} onChange={() => toggleType(g.type)}>
                {g.name}
              </Checkbox>
            ))}
          </Popover>
        </div>
      </PageHead>

      <div data-dash className={cx(GRID, 'fit:flex-1 fit:grid-rows-[minmax(0,1.05fr)_minmax(0,1fr)]')}>
        <div className={cx(GRID, 'grid-cols-[minmax(0,1fr)_minmax(0,1.04fr)] nofit:@max-[900px]/main:grid-cols-1')}>
          <OccupancyBreakdown d="0ms" data={data} hidden={hiddenTypes} />
          <div className={cx(GRID, 'min-w-0 grid-rows-[auto_1fr]')}>
            <OnSiteCard d="90ms" seated={seated} waiting={waiting} total={data.todayBookings.length} />
            <div className={cx(GRID, 'grid-cols-2 @max-[400px]/main:grid-cols-1')}>
              <RevenueCard
                d="180ms"
                items={[
                  { label: '이번 달 매출', value: data.monthRevenue, note: `${data.monthCount}건` },
                  { label: '오늘 이용 매출', value: data.next7.byDate[0]?.amount ?? 0, note: `${data.next7.byDate[0]?.count ?? 0}건` },
                  { label: '앞으로 7일 예약', value: data.next7.amount, note: `${data.next7.count}건` },
                ]}
              />
              <ReportCard d="270ms" href={reportHref} month={mm} />
            </div>
          </div>
        </div>
        <div className={cx(GRID, 'grid-cols-[minmax(0,2.65fr)_minmax(250px,1fr)] @max-[780px]/main:grid-cols-1')}>
          <NextSevenCard d="360ms" data={data} reportHref={reportHref} />
          <OccupancyGauge
            d="450ms"
            upcoming7={data.upcoming7}
            occ7={occ7}
            modes={[
              { id: 'today', label: '오늘', color: 'var(--color-x-blue-soft)', value: pct(totalSold, totalUnits), note: `${totalSold} / ${totalUnits} 운영 유닛` },
              { id: 'tomorrow', label: '내일', color: 'var(--color-x-blue)', value: pct(data.tomorrow.sold, data.tomorrow.total), note: `${data.tomorrow.sold} / ${data.tomorrow.total} 내일` },
              { id: 'week', label: '7일', color: 'var(--color-x-soft-2)', value: occ7, note: '앞으로 7일 평균' },
            ]}
          />
        </div>
      </div>
    </>
  );
}
