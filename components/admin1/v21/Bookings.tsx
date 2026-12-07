'use client';

/*
  /admin1 예약 관리 — Dashboard v21 pages/Invoice.jsx · widgets/StatCard.jsx 를 그대로 옮기고 데이터만 스노위 예약으로.
  거르기·검색·정렬은 주소(?status·q·from·to·sort)에 남겨 서버가 다시 읽는다(새로고침·공유해도 그대로).
*/

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { BTN, CARD, CARD_ACTIONS, CARD_HEAD, CHIP, CIRCLE, DOT, INPUT, LIFT, RV } from '@/components/admin1/v21/cls';
import { Sparkline } from '@/components/admin1/v21/Charts';
import { Icon } from '@/components/admin1/v21/Icon';
import { Avatar, CountUp, css, cx, Dropdown, Empty, Menu, PageHead, Popover, Segmented, useToggle } from '@/components/admin1/v21/ui';
import type { BookingListItem } from '@/lib/admin/bookings';
import { statusBadge, unitOrType, type BadgeTone } from '@/lib/admin/labels';
import { formatDateTimeKorean, formatPhone } from '@/lib/format';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const dateKo = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일 (${WEEK[new Date(`${iso}T00:00:00Z`).getUTCDay()]})`;

/** 상태 배지 색 → 레퍼런스 칩 색 */
const TONE: Record<BadgeTone, string> = { success: CHIP.green, warning: CHIP.amber, error: CHIP.red, info: CHIP.blue, neutral: CHIP.base, manual: CHIP.violet };

export function StatusChip({ b }: { b: Pick<BookingListItem, 'status' | 'cancelError' | 'refundMethod'> }) {
  const s = statusBadge({ status: b.status, cancel_error: b.cancelError, refund_method: b.refundMethod });
  return (
    <span className={TONE[s.tone]}>
      <i className={cx(DOT, 'size-1.5')} style={css({ '--c': 'currentColor' })} />
      {s.label}
    </span>
  );
}

/** KPI 칸 — 레퍼런스 StatCard(아이콘 · 이름 · 올라가는 숫자 · 메모) */
const FORMATS = {
  count: (v: number) => `${Math.round(v)}건`,
  won: (v: number) => `₩${Math.round(v).toLocaleString('ko-KR')}`,
  plain: (v: number) => String(Math.round(v)),
  pct: (v: number) => `${(Math.round(v * 10) / 10).toFixed(1)}%`,
};

/** value 는 올라가는 숫자(kind 로 표기), text 를 주면 그 글자를 그대로(서버 화면에서도 쓰게 함수 대신 이름으로 받는다) */
export function StatCard({ d, icon, label, value = 0, kind = 'plain', text, note, tone, href, spark }: { d: string; icon: string; label: string; value?: number; kind?: keyof typeof FORMATS; text?: string; note?: string; tone?: 'dark' | 'blue'; href?: string; spark?: number[] }) {
  const body = (
    <>
      <div className={cx('flex items-center gap-2.5', RV)} style={css({ '--i': 0 })}>
        <span
          className={cx(
            'grid size-[38px] flex-none place-items-center rounded-full [transition:transform_.45s_var(--ease-x-spring)] group-hover:[transform:rotate(-10deg)_scale(1.08)]',
            tone ? 'bg-white/[.14]' : 'bg-x-soft',
          )}
        >
          <Icon name={icon} size={19} />
        </span>
        <span className={cx('min-w-0 flex-1 truncate text-sm', tone ? 'text-white/[.62]' : 'text-x-muted')}>{label}</span>
      </div>
      <div className={cx('flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5', RV)} style={css({ '--i': 1 })}>
        <strong className="text-[30px] leading-[1.1] font-medium tracking-[-0.035em] tabular-nums">
          {text ?? <CountUp value={value} format={FORMATS[kind]} />}
        </strong>
      </div>
      {note && (
        <p className={cx('mt-auto text-[12.5px]', tone ? 'text-white/[.62]' : 'text-x-muted', RV)} style={css({ '--i': 2 })}>
          {note}
        </p>
      )}
      {spark && spark.length > 0 && (
        <div className={cx('-mx-5 -mb-[18px] mt-auto', RV)} style={css({ '--i': 2 })}>
          <Sparkline values={spark} color={tone ? '#fff' : undefined} />
        </div>
      )}
    </>
  );
  const cls = cx(
    CARD,
    LIFT,
    'group flex min-h-[156px] flex-col gap-3 overflow-hidden px-5 py-[18px]',
    tone === 'dark' && 'bg-x-solid text-white',
    tone === 'blue' && 'bg-x-blue text-white',
  );
  return href ? (
    <Link href={href} className={cls} style={css({ '--d': d })}>
      {body}
    </Link>
  ) : (
    <section className={cls} style={css({ '--d': d })}>
      {body}
    </section>
  );
}

/** 예약 줄 — 레퍼런스 .inv-row(본문 폭에 따라 열이 줄어듦: 1000px 이하 '예약 시각' 열 숨김, 700px 이하 두 줄 카드).
    열: 예약자 · 예약 · 메모(2026-12-07) · 예약 시각 · 이용일 · 금액 · 상태 · 메뉴 */
const INV_ROW =
  'grid grid-cols-[minmax(170px,1.2fr)_minmax(110px,.8fr)_minmax(120px,1.2fr)_104px_104px_104px_108px_32px] items-center gap-3.5 rounded-2xl px-3 py-[11px] ' +
  '@max-[1000px]/main:grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)_minmax(0,1fr)_100px_100px_104px_32px] @max-[1000px]/main:[&>:nth-child(4)]:hidden ' +
  '@max-[700px]/main:grid-cols-[minmax(0,1fr)_auto_auto] @max-[700px]/main:gap-y-1.5 @max-[700px]/main:[&>:nth-child(1)]:[grid-area:1/1] @max-[700px]/main:[&>:nth-child(2)]:[grid-area:2/1] @max-[700px]/main:[&>:nth-child(2)]:pl-[50px] @max-[700px]/main:[&>:nth-child(3)]:[grid-area:3/1/4/3] @max-[700px]/main:[&>:nth-child(3)]:pl-[50px] @max-[700px]/main:[&>:nth-child(5)]:hidden @max-[700px]/main:[&>:nth-child(6)]:[grid-area:1/2] @max-[700px]/main:[&>:nth-child(6)]:justify-self-end @max-[700px]/main:[&>:nth-child(7)]:[grid-area:2/2] @max-[700px]/main:[&>:nth-child(7)]:justify-self-end @max-[700px]/main:[&>:nth-child(8)]:[grid-area:1/3/3/4]';
const INV_STRONG = 'truncate text-sm font-medium';
const INV_EM = 'truncate text-[12.5px] text-x-muted not-italic';

type Filters = { status: string; q: string; from?: string; to?: string; sort?: string };

function RowMenu({ b }: { b: BookingListItem }) {
  const menu = useToggle();
  return (
    <div className="relative" onClick={(e) => e.stopPropagation()}>
      <button type="button" className={cx(CIRCLE.base, CIRCLE.xs, CIRCLE.soft, menu.open && CIRCLE.open)} onClick={menu.toggle} aria-label={`${b.guestName} 예약 메뉴`}>
        <Icon name="more" size={16} />
      </button>
      <Popover open={menu.open} onClose={menu.close}>
        <Menu
          onDone={menu.close}
          items={[
            { label: '예약 상세', icon: 'eye', href: `/admin1/bookings/${b.id}` },
            { label: '현장 배정', icon: 'pin', href: `/admin1/board?date=${b.date}` },
            ...(b.guestPhone ? [{ label: `전화 ${formatPhone(b.guestPhone)}`, icon: 'send', href: `tel:${b.guestPhone}`, external: true }] : []),
          ]}
        />
      </Popover>
    </div>
  );
}

export function Bookings1({
  items,
  total,
  page,
  pages,
  counts,
  filters,
  today,
  statuses,
  sorts,
}: {
  items: BookingListItem[];
  total: number;
  page: number;
  pages: number;
  counts: { today: number; upcoming: number; stuck: number; pending: number };
  filters: Filters;
  today: string;
  statuses: { value: string; label: string }[];
  sorts: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [q, setQ] = useState(filters.q);
  const byDate = (filters.sort ?? (filters.q ? 'date_desc' : 'date_asc')) !== 'paid';

  const go = (patch: Partial<Filters> & { page?: number }) => {
    const { page: nextPage, ...rest } = patch;
    const next: Record<string, string | undefined> = { ...filters, ...rest, page: nextPage ? String(nextPage) : undefined };
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v && !(k === 'status' && v === 'confirmed')) u.set(k, v); // 기본(예약 확정)은 주소에서 생략
    const s = u.toString();
    router.push(`/admin1/bookings${s ? `?${s}` : ''}`, { scroll: false });
  };

  // 기간 고르기(레퍼런스에는 없는 자리 — 같은 Dropdown 으로)
  const monthFrom = `${today.slice(0, 7)}-01`;
  const period = !filters.from && !filters.to ? 'upcoming' : filters.from === today && filters.to === today ? 'today' : filters.from === monthFrom && !filters.to ? 'month' : filters.from === '2000-01-01' ? 'all' : 'custom';
  const periods = [
    { value: 'upcoming', label: '오늘부터' },
    { value: 'today', label: '오늘만' },
    { value: 'month', label: '이번 달 1일부터' },
    { value: 'all', label: '지난 예약 포함' },
    ...(period === 'custom' ? [{ value: 'custom', label: `${filters.from ?? ''} ~ ${filters.to ?? ''}` }] : []),
  ];
  const setPeriod = (v: string) => {
    if (v === 'upcoming') go({ from: undefined, to: undefined });
    else if (v === 'today') go({ from: today, to: today });
    else if (v === 'month') go({ from: monthFrom, to: undefined });
    else if (v === 'all') go({ from: '2000-01-01', to: undefined });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    go({ q: q.trim() || undefined });
  };

  return (
    <>
      <PageHead title="예약 관리" crumbs={[{ label: '개요', href: '/admin1' }, { label: '예약 관리' }]}>
        <Link href="/admin1/bookings" className={cx(BTN.sm, BTN.outline)}>
          <Icon name="x" size={15} /> 초기화
        </Link>
        <Link href="/admin1/board" className={cx(BTN.sm, BTN.blue, BTN.shine)}>
          <Icon name="pin" size={16} stroke={2} /> 현장 배정
        </Link>
      </PageHead>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
        <div className="grid grid-cols-4 gap-[18px] @max-[1000px]/main:grid-cols-2 @max-[420px]/main:grid-cols-1">
          <StatCard d="0ms" icon="door" label="오늘 예약" value={counts.today} kind="count" note="확정 · 입실 · 퇴실" tone="dark" href={`/admin1/bookings?status=active&from=${today}&to=${today}`} />
          <StatCard d="70ms" icon="calendar" label="오늘 이후 예약" value={counts.upcoming} kind="count" note="확정 · 입실 · 퇴실" href="/admin1/bookings?status=active" />
          <StatCard d="140ms" icon="alert" label="환불 처리 중" value={counts.stuck} kind="count" note="재시도 · 계좌 환불 필요" href="/admin1/bookings?status=cancel_requested" />
          <StatCard d="210ms" icon="clock" label="결제 대기" value={counts.pending} kind="count" note="10분 안에 결제 안 하면 풀림" href="/admin1/bookings?status=pending_payment" />
        </div>

        <section className={CARD} style={css({ '--d': '280ms' })}>
          <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
            <Segmented size="sm" label="예약 상태" items={statuses} value={filters.status} onChange={(status) => go({ status })} className="max-w-full overflow-x-auto [scrollbar-width:none]" />
            <div className={CARD_ACTIONS}>
              <form className="relative @max-[700px]/main:flex-[1_1_180px]" onSubmit={submit} role="search">
                <Icon name="search" size={16} className="pointer-events-none absolute top-1/2 left-[13px] -translate-y-1/2 text-x-muted" />
                <input
                  className={cx(INPUT, 'h-[38px] w-[210px] rounded-full pl-[38px] text-[13.5px] @max-[700px]/main:w-full')}
                  type="search"
                  placeholder="이름 · 휴대폰 · 예약번호"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="예약 검색"
                />
              </form>
              <Dropdown value={period} options={periods} onChange={setPeriod} label="기간" />
              <Dropdown value={filters.sort ?? (filters.q ? 'date_desc' : 'date_asc')} options={sorts} onChange={(sort) => go({ sort })} label="정렬" />
            </div>
          </header>
          <p className={cx('mx-0.5 mt-2.5 text-[12.5px] text-x-muted', RV)} style={css({ '--i': 0 })}>
            {filters.q ? `'${filters.q}' 검색 ${total}건 — 이용일과 관계없이 전체에서` : `${total}건`}
          </p>

          <div className="mt-4" role="table" aria-label="예약">
            <div className={cx(INV_ROW, 'cursor-default py-1.5 text-[11.5px] font-medium tracking-[0.05em] text-x-muted uppercase @max-[700px]/main:hidden', RV)} role="row" style={css({ '--i': 1 })}>
              <span role="columnheader">예약자</span>
              <span role="columnheader">예약</span>
              <span role="columnheader">메모</span>
              <span role="columnheader">예약 시각</span>
              <span role="columnheader">이용일</span>
              <span role="columnheader">금액</span>
              <span role="columnheader">상태</span>
              <span />
            </div>
            <div key={`${filters.status}/${filters.sort}/${filters.q}/${filters.from}/${filters.to}/${page}`}>
              {items.map((b, k) => (
                <div
                  key={b.id}
                  className={cx(
                    INV_ROW,
                    'cursor-pointer [transition:background_.2s] hover:bg-x-soft focus-visible:bg-x-soft',
                    // 이용일 순일 때 날짜가 바뀌는 곳에 구분선
                    byDate && k > 0 && items[k - 1].date !== b.date && "relative mt-3 before:pointer-events-none before:absolute before:inset-x-3 before:-top-1.5 before:border-t before:border-x-line before:content-['']",
                    RV,
                  )}
                  role="row"
                  tabIndex={0}
                  style={css({ '--i': Math.min(k, 8) + 2 })}
                  onClick={() => router.push(`/admin1/bookings/${b.id}`)}
                  onKeyDown={(e) => e.key === 'Enter' && router.push(`/admin1/bookings/${b.id}`)}
                >
                  <span className="flex min-w-0 items-center gap-3" role="cell">
                    <Avatar name={b.guestName} size={38} />
                    <span className="grid min-w-0">
                      <strong className={INV_STRONG}>{b.guestName}</strong>
                      <em className={INV_EM}>{b.guestPhone ? formatPhone(b.guestPhone) : '—'}</em>
                    </span>
                  </span>
                  <span className="grid min-w-0" role="cell">
                    <strong className={INV_STRONG}>#{b.lookupCode ?? '—'}</strong>
                    <em className={INV_EM}>{unitOrType(b)}</em>
                  </span>
                  {/* 관리자 메모(2026-12-07) — 두 줄까지, 마우스를 올리면 전체. 폰(700px 이하)에서는 셋째 줄 */}
                  <span role="cell" className="min-w-0" title={b.note ?? undefined}>
                    {b.note && (
                      <span className="flex min-w-0 items-start gap-1.5 text-[13px] leading-snug text-x-ink-2">
                        <Icon name="edit" size={13} className="mt-[3px] flex-none text-x-blue" />
                        <span className="line-clamp-2 break-all whitespace-pre-line">{b.note}</span>
                      </span>
                    )}
                  </span>
                  <span role="cell" className="text-[13.5px] text-x-ink-2">
                    {formatDateTimeKorean(b.createdAt).slice(5)}
                  </span>
                  <span role="cell" className={cx('text-[13.5px] text-x-ink-2', b.status === 'cancel_requested' && 'font-medium text-x-red')}>
                    {dateKo(b.date)}
                  </span>
                  <strong role="cell" className="truncate text-[14.5px] font-semibold tabular-nums">
                    ₩{b.amount.toLocaleString('ko-KR')}
                  </strong>
                  <span role="cell">
                    <StatusChip b={b} />
                  </span>
                  <span role="cell" className="justify-self-end">
                    <RowMenu b={b} />
                  </span>
                </div>
              ))}
            </div>
          </div>
          {items.length === 0 && <Empty icon="statement" title="조건에 맞는 예약이 없습니다" text="상태 · 기간을 바꾸거나 검색어를 지워 보세요." />}

          {pages > 1 && (
            <nav className={cx('mt-4 flex items-center justify-center gap-2.5', RV)} style={css({ '--i': 10 })}>
              <button type="button" className={cx(CIRCLE.base, CIRCLE.sm, 'disabled:cursor-not-allowed disabled:opacity-45')} disabled={page <= 1} onClick={() => go({ page: page - 1 })} aria-label="이전 쪽">
                <Icon name="chevronLeft" size={16} />
              </button>
              <span className="text-x-muted tabular-nums">
                {page} / {pages}
              </span>
              <button type="button" className={cx(CIRCLE.base, CIRCLE.sm, 'disabled:cursor-not-allowed disabled:opacity-45')} disabled={page >= pages} onClick={() => go({ page: page + 1 })} aria-label="다음 쪽">
                <Icon name="chevronRight" size={16} />
              </button>
            </nav>
          )}
        </section>
      </div>
    </>
  );
}
