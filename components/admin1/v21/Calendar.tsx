'use client';

/*
  /admin1 운영 달력 — Dashboard v21 pages/Calendar.jsx 구조(왼쪽 달력 · 오른쪽 고른 날 / 이번 달 / 다가오는 일정)로.
  데이터·동작은 기존 /admin/calendar 그대로: 날짜마다 확정 예약 수·휴무·예약 잠금(메모)·공휴일·성수기,
  날짜를 고르면 그날 예약(dayBookingsAction)과 휴무·잠금 스위치(setDateFlagAction).
  레퍼런스의 '일정 종류' 칩은 달력에 보일 표시(예약·휴무·잠금·공휴일·성수기) 거르기로.
*/

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition, type ReactNode } from 'react';

import { StatusChip } from '@/components/admin1/v21/Bookings';
import { BTN, CARD, CARD_ACTIONS, CARD_HEAD, CHIP, CIRCLE, DOT, H3, INPUT } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { css, cx, Empty, PageHead, Toggle } from '@/components/admin1/v21/ui';
import { dayBookingsAction } from '@/lib/admin/actions';
import type { BookingListItem } from '@/lib/admin/bookings';
import type { CalendarDayInfo } from '@/lib/admin/config';
import { setDateFlagAction } from '@/lib/admin/config-actions';
import { unitOrType } from '@/lib/admin/labels';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const LONG_WEEK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const CONFIRMED = ['confirmed', 'checked_in', 'checked_out'];

/** 달력에 보일 표시 — 레퍼런스 EVENT_TYPES 자리(색은 남색 팔레트 + 의미색) */
const KINDS = {
  booked: { label: '예약', color: 'var(--color-x-blue)' },
  closed: { label: '휴무', color: 'var(--color-x-solid)' },
  locked: { label: '잠금', color: 'var(--color-x-amber)' },
  holiday: { label: '공휴일', color: 'var(--color-x-red)' },
  peak: { label: '성수기', color: 'var(--color-x-blue-2)' },
} as const;
type Kind = keyof typeof KINDS;

/** 달력 칸 안의 일정 — 레퍼런스 .cal-evs i (색 14% 바탕 + 85% 글자) */
const EV = 'block truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium not-italic text-[color-mix(in_srgb,var(--c)_85%,black)] bg-[color-mix(in_srgb,var(--c)_14%,white)]';
/** 달력 안 차례 등장 — 레퍼런스 '.cal .rv'(짧게) */
const CRV = '[animation:x-rise_.35s_var(--ease-x)_backwards] [animation-delay:calc(var(--i,0)*20ms)]';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split('-').map(Number);
  return iso(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
}
/** 일요일 시작 6주 격자(2026-12-02 운영자 요청 — 레퍼런스는 월요일 시작) */
function monthGrid(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = first.getUTCDay();
  return Array.from({ length: 42 }, (_, k) => iso(new Date(Date.UTC(y, m - 1, 1 - lead + k))));
}
const dayTitle = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();

export function Calendar1({ ym, days, today }: { ym: string; days: Record<string, CalendarDayInfo>; today: string }) {
  const router = useRouter();
  const [dir, setDir] = useState(0);
  const [kinds, setKinds] = useState<Set<Kind>>(() => new Set(Object.keys(KINDS) as Kind[]));
  const inMonth = (d: string) => d.slice(0, 7) === ym;
  const [sel, setSel] = useState(() => (inMonth(today) ? today : `${ym}-01`));
  // 달을 넘기면(서버에서 새 달 데이터가 오면) 고른 날을 그 달로 — 렌더 중 이전 달 기억과 비교(효과 대신)
  const [shownYm, setShownYm] = useState(ym);
  if (shownYm !== ym) {
    setShownYm(ym);
    setSel(inMonth(today) ? today : `${ym}-01`);
  }

  const go = (n: number) => {
    setDir(n);
    router.push(`/admin1/calendar?month=${shiftMonth(ym, n)}`, { scroll: false });
  };
  const goToday = () => {
    setDir(Math.sign(today.slice(0, 7).localeCompare(ym)));
    if (inMonth(today)) setSel(today);
    else router.push('/admin1/calendar', { scroll: false });
  };
  const toggleKind = (k: Kind) =>
    setKinds((s) => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  // 주말 요금일(공휴일 전날 포함 — 다음 달 1일이 공휴일인 경우는 표시만 생략)
  const nextDay = (d: string) => iso(new Date(new Date(`${d}T00:00:00Z`).getTime() + 86400000));
  const weekendRate = (d: string) => {
    const info = days[d];
    if (!info) return false;
    const w = dow(d);
    return info.peak || w === 0 || w === 5 || w === 6 || !!info.holiday || !!days[nextDay(d)]?.holiday;
  };

  const eventsOf = (d: string): { kind: Kind; text: string }[] => {
    const info = days[d];
    if (!info) return [];
    const ev: { kind: Kind; text: string }[] = [];
    if (info.closed !== null) ev.push({ kind: 'closed', text: info.closed ? `휴무 · ${info.closed}` : '휴무' });
    if (info.locked !== null) ev.push({ kind: 'locked', text: info.locked ? `잠금 · ${info.locked}` : '예약 잠금' });
    if (info.holiday) ev.push({ kind: 'holiday', text: info.holiday });
    if (info.booked > 0) ev.push({ kind: 'booked', text: `예약 ${info.booked}` });
    if (info.peak) ev.push({ kind: 'peak', text: '성수기' });
    return ev.filter((e) => kinds.has(e.kind));
  };

  const cells = monthGrid(ym);
  const monthDays = Object.keys(days).sort();
  const monthBooked = monthDays.reduce((a, d) => a + days[d].booked, 0);
  const offDays = monthDays.filter((d) => days[d].closed !== null || days[d].locked !== null).length;
  const openShare = monthDays.length ? ((monthDays.length - offDays) / monthDays.length) * 100 : 100;
  const upcoming = monthDays.filter((d) => d >= today && (days[d].closed !== null || days[d].locked !== null || days[d].holiday)).slice(0, 6);
  const [y, m] = ym.split('-').map(Number);

  return (
    <>
      <PageHead title="운영 달력" crumbs={[{ label: '개요', href: '/admin1' }, { label: '운영 달력' }]}>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(KINDS) as Kind[]).map((k) => {
            const on = kinds.has(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => toggleKind(k)}
                className={cx(
                  'inline-flex h-[34px] items-center gap-[7px] rounded-full pr-[13px] pl-[11px] text-[13px] font-medium [transition:background_.2s,color_.2s,box-shadow_.2s,transform_.3s_var(--ease-x-spring)] active:[transform:scale(.94)]',
                  on ? 'bg-x-card text-x-ink shadow-[inset_0_0_0_1px_var(--color-x-line),0_6px_14px_-10px_rgba(0,0,0,.35)]' : 'bg-transparent text-x-muted',
                )}
              >
                <i className={cx(DOT, '[transition:background_.2s,box-shadow_.2s]', !on && 'bg-transparent shadow-[inset_0_0_0_1.5px_var(--c)]')} style={css({ '--c': KINDS[k].color })} />
                {KINDS[k].label}
              </button>
            );
          })}
        </div>
        <Link href={`/admin1/board?date=${sel}`} className={cx(BTN.sm, BTN.blue)}>
          <Icon name="pin" size={16} stroke={2} /> 그날 현장 배정
        </Link>
      </PageHead>

      <div className="grid grid-cols-[minmax(0,2.1fr)_minmax(270px,1fr)] items-start gap-[18px] compact:gap-3.5 @max-[860px]/main:grid-cols-1">
        {/* 달력 */}
        <section className={cx(CARD, 'flex flex-col gap-3')} style={css({ '--d': '0ms' })}>
          <header className={cx('flex flex-wrap items-center justify-between gap-3', CRV)} style={css({ '--i': 0 })}>
            <h3 key={ym} className="text-[22px] font-medium tracking-[-0.02em] [animation:x-rise_.5s_var(--ease-x)_backwards]">
              {y}년 {m}월
            </h3>
            <div className={CARD_ACTIONS}>
              <button type="button" className={cx(BTN.sm, BTN.outline)} onClick={goToday}>
                오늘
              </button>
              <button type="button" className={cx(CIRCLE.base, CIRCLE.sm)} onClick={() => go(-1)} aria-label="이전 달">
                <Icon name="chevronLeft" size={18} />
              </button>
              <button type="button" className={cx(CIRCLE.base, CIRCLE.sm)} onClick={() => go(1)} aria-label="다음 달">
                <Icon name="chevronRight" size={18} />
              </button>
            </div>
          </header>

          <div className={cx('grid grid-cols-7 gap-1.5 text-center text-xs font-medium text-x-muted @max-[420px]/main:gap-[3px]', CRV)} style={css({ '--i': 1 })}>
            {WEEK.map((w, i) => (
              <span key={w} className={cx(i === 0 && 'text-x-red', i === 6 && 'text-x-blue-2')}>
                {w}
              </span>
            ))}
          </div>

          <div
            key={ym}
            className={cx(
              'grid grid-cols-7 gap-1.5 @max-[420px]/main:gap-[3px]',
              dir > 0 && '[animation:x-cal-slide-left_.25s_var(--ease-x)_backwards]',
              dir < 0 && '[animation:x-cal-slide-right_.25s_var(--ease-x)_backwards]',
            )}
          >
            {cells.map((d, k) => {
              const own = inMonth(d);
              const evs = own ? eventsOf(d) : [];
              const isSel = own && d === sel;
              const closed = own && days[d]?.closed !== null;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={!own}
                  className={cx(
                    'relative flex min-h-[94px] min-w-0 flex-col gap-1 rounded-2xl p-[7px] text-left [transition:background_.2s,box-shadow_.25s,transform_.3s_var(--ease-x-spring)] active:[transform:scale(.96)] compact:min-h-[78px]',
                    '@max-[700px]/main:min-h-[58px] @max-[700px]/main:items-center @max-[700px]/main:px-0.5 @max-[700px]/main:py-1.5',
                    own && weekendRate(d) ? 'bg-x-blue-bg hover:bg-[color-mix(in_srgb,var(--color-x-blue-bg)_70%,var(--color-x-blue-soft))]' : 'bg-x-soft hover:bg-x-soft-2',
                    closed && 'bg-x-soft-2',
                    !own && 'cursor-default opacity-[.42]',
                    isSel && 'bg-white shadow-[inset_0_0_0_1.5px_var(--color-x-ink),0_12px_22px_-16px_rgba(0,0,0,.4)] hover:bg-white',
                    // 처음 나올 때 현장 배정 자리 칸처럼 왼쪽 위부터 물결로 튀어나옴(달 넘김은 미끄러짐만)
                    dir === 0 && 'animate-x-dot-in [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+260ms+var(--w)*28ms)] settled:[animation-delay:calc(var(--w)*14ms)]',
                  )}
                  style={css({ '--k': k, '--w': (k % 7) + Math.floor(k / 7) })}
                  onClick={() => own && setSel(d)}
                  aria-label={`${dayTitle(d)}${evs.length ? `, ${evs.map((e) => e.text).join(', ')}` : ''}`}
                  aria-pressed={isSel}
                >
                  <span
                    className={cx(
                      'grid size-7 flex-none place-items-center rounded-full text-[13.5px] font-medium @max-[860px]/main:size-6 @max-[860px]/main:text-[12.5px]',
                      d < today && 'text-x-muted',
                      d === today && 'bg-x-blue text-white shadow-[0_6px_14px_-6px_var(--color-x-blue)] [animation:x-pulse_2.4s_1.5s_infinite]',
                    )}
                  >
                    {Number(d.slice(8))}
                  </span>
                  <span className="grid min-w-0 gap-[3px] @max-[700px]/main:hidden">
                    {evs.slice(0, 2).map((e) => (
                      <i key={e.kind} className={cx(EV, e.kind === 'peak' && 'bg-white/75')} style={css({ '--c': KINDS[e.kind].color })}>
                        {e.text}
                      </i>
                    ))}
                    {evs.length > 2 && <em className="pl-1 text-[10.5px] text-x-muted not-italic">+{evs.length - 2}</em>}
                  </span>
                  <span className="hidden justify-center gap-[3px] @max-[700px]/main:flex" aria-hidden="true">
                    {evs.slice(0, 3).map((e) => (
                      <i key={e.kind} className="size-[5px] rounded-full bg-[var(--c)]" style={css({ '--c': KINDS[e.kind].color })} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <p className={cx('text-center text-xs text-x-muted @max-[700px]/main:hidden', CRV)} style={css({ '--i': 2 })}>
            옅은 남색 칸은 주말 요금일 · 날짜를 누르면 오른쪽에서 휴무 · 잠금을 바꾸고 그날 예약을 봅니다.
          </p>
        </section>

        {/* 오른쪽 */}
        <div className="grid content-start gap-[18px] compact:gap-3.5 @max-[860px]/main:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
          <DayCard key={sel} d={sel} info={days[sel]} weekend={weekendRate(sel)} />

          <section className={CARD} style={css({ '--d': '160ms' })}>
            <header className={cx(CARD_HEAD, CRV)} style={css({ '--i': 0 })}>
              <h3 className={H3}>이번 달</h3>
            </header>
            <div className={cx('mt-3 grid grid-cols-2 gap-2.5', CRV)} style={css({ '--i': 1 })}>
              <span className="grid rounded-[14px] bg-x-soft px-3.5 py-3">
                <em className="text-xs text-x-muted not-italic">확정 예약</em>
                <strong className="text-lg font-semibold tabular-nums">{monthBooked.toLocaleString('ko-KR')}건</strong>
              </span>
              <span className="grid rounded-[14px] bg-x-soft px-3.5 py-3">
                <em className="text-xs text-x-muted not-italic">휴무 · 잠금</em>
                <strong className={cx('text-lg font-semibold tabular-nums', offDays > 0 && 'text-x-red')}>{offDays}일</strong>
              </span>
            </div>
            <div className={cx('mt-3 h-2 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--color-x-red)_70%,white)]', CRV)} style={css({ '--i': 2 })} title={`운영일 ${monthDays.length - offDays} / ${monthDays.length}`}>
              <i
                className="block h-full origin-left rounded-[inherit] bg-x-green [transition:width_.6s_var(--ease-x)] [animation:x-grow-x_.9s_var(--ease-x)_backwards] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+500ms)]"
                style={{ width: `${openShare}%` }}
              />
            </div>
          </section>

          <section className={CARD} style={css({ '--d': '230ms' })}>
            <header className={cx(CARD_HEAD, CRV)} style={css({ '--i': 0 })}>
              <h3 className={H3}>다가오는 일정</h3>
              <span className={CHIP.base}>{upcoming.length}</span>
            </header>
            <ul className="mt-2.5 grid gap-0.5">
              {upcoming.map((d, k) => {
                const info = days[d];
                const kind: Kind = info.closed !== null ? 'closed' : info.locked !== null ? 'locked' : 'holiday';
                const title = info.closed !== null ? '휴무' : info.locked !== null ? '예약 잠금' : (info.holiday ?? '');
                const note = info.closed ?? info.locked ?? (info.holiday && info.closed === null && info.locked === null ? '공휴일' : '');
                return (
                  <li key={d} className={CRV} style={css({ '--i': k + 1 })}>
                    <button type="button" onClick={() => setSel(d)} className="flex w-full items-center gap-3 rounded-[14px] p-2 text-left [transition:background_.2s] hover:bg-x-soft">
                      <span
                        className="grid size-[46px] flex-none place-items-center rounded-[14px] bg-[color-mix(in_srgb,var(--c)_13%,white)] text-[10.5px] leading-[1.1] text-[color-mix(in_srgb,var(--c)_85%,black)]"
                        style={css({ '--c': KINDS[kind].color })}
                      >
                        <b className="text-[17px] font-semibold">{Number(d.slice(8))}</b>
                        {Number(d.slice(5, 7))}월
                      </span>
                      <span className="grid min-w-0 flex-1">
                        <strong className="truncate text-[13.5px] font-medium">{title}</strong>
                        <em className="truncate text-xs text-x-muted not-italic">{[LONG_WEEK[dow(d)], note].filter(Boolean).join(' · ')}</em>
                      </span>
                      <span className="text-[13px] font-semibold tabular-nums">{info.booked ? `예약 ${info.booked}` : ''}</span>
                    </button>
                  </li>
                );
              })}
              {upcoming.length === 0 && <li className="px-2 py-3 text-[13px] text-x-muted">이번 달 남은 휴무 · 잠금 · 공휴일이 없습니다</li>}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

/** 고른 날 — 레퍼런스 오른쪽 첫 카드(날짜 + 일정 목록) 자리: 휴무·잠금 스위치 + 그날 예약 */
function DayCard({ d, info, weekend }: { d: string; info: CalendarDayInfo | undefined; weekend: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [rows, setRows] = useState<BookingListItem[] | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let alive = true;
    dayBookingsAction(d).then((r) => {
      if (!alive) return;
      if (r.ok) setRows(r.data ?? []);
      else setLoadError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [d]);

  if (!info) return null;

  function run(kind: 'closed' | 'locked', on: boolean, note: string) {
    setError('');
    start(async () => {
      const r = await setDateFlagAction(d, kind, on, note);
      if (!r.ok) return setError(r.error);
      router.refresh();
    });
  }

  const sub = [LONG_WEEK[dow(d)], info.holiday, info.peak && '성수기', weekend && '주말 요금'].filter(Boolean).join(' · ');
  const active = (rows ?? []).filter((b) => CONFIRMED.includes(b.status));

  return (
    <section className={CARD} style={css({ '--d': '90ms' })}>
      <header className={cx(CARD_HEAD, CRV)} style={css({ '--i': 0 })}>
        <div>
          <h3 className={H3}>{dayTitle(d)}</h3>
          <p className="mt-0.5 text-[13px] text-x-muted">{sub}</p>
        </div>
        <Link href={`/admin1/board?date=${d}`} className={cx(CIRCLE.base, CIRCLE.sm, CIRCLE.blue, CIRCLE.go)} aria-label="그날 현장 배정">
          <Icon name="arrowUpRight" size={17} />
        </Link>
      </header>

      {/* 휴무 · 예약 잠금 — 레퍼런스 agenda 줄 결(왼쪽 색 띠) */}
      <ul className="mt-3.5 grid gap-2">
        <FlagRow
          key={`c${info.closed}`}
          i={1}
          color={KINDS.closed.color}
          title="휴무"
          desc="운영 안 함 · 손님 달력 '휴장' · 이미 있는 예약은 따로 취소"
          on={info.closed !== null}
          savedNote={info.closed ?? ''}
          pending={pending}
          onToggle={(on, note) => run('closed', on, note)}
          onNote={(note) => run('closed', true, note)}
        />
        <FlagRow
          key={`l${info.locked}`}
          i={2}
          color={KINDS.locked.color}
          title="예약 잠금"
          desc="운영은 하되 새 온라인 예약만 막음 · 손님 달력 '마감'"
          on={info.locked !== null}
          savedNote={info.locked ?? ''}
          pending={pending}
          onToggle={(on, note) => run('locked', on, note)}
          onNote={(note) => run('locked', true, note)}
        />
      </ul>
      {error && (
        <p role="alert" className="mt-2.5 rounded-[14px] bg-x-red-bg px-3.5 py-2.5 text-[13px] text-x-red">
          {error}
        </p>
      )}

      {/* 그날 예약 */}
      <div className={cx('mt-4 flex items-baseline justify-between', CRV)} style={css({ '--i': 3 })}>
        <p className="text-sm font-semibold">
          그날 예약 <span className="font-normal text-x-muted tabular-nums">{info.booked}</span>
        </p>
        <Link href={`/admin1/bookings?status=active&from=${d}&to=${d}`} className="text-[12.5px] font-medium text-x-blue">
          전체 보기
        </Link>
      </div>
      {loadError ? (
        <p role="alert" className="mt-2 text-[13px] text-x-red">
          {loadError}
        </p>
      ) : rows === null ? (
        <p className="mt-2 text-[13px] text-x-muted">불러오는 중…</p>
      ) : active.length === 0 ? (
        <Empty icon="calendar" title="이날 예약이 없습니다" />
      ) : (
        <ul className="mt-2 grid gap-2">
          {active.slice(0, 6).map((b, k) => (
            <AgendaItem key={b.id} i={k + 4} color={KINDS.booked.color}>
              <Link href={`/admin1/bookings/${b.id}`} className="grid min-w-0 flex-1">
                <strong className="truncate text-sm font-medium">{b.guestName}</strong>
                <em className="truncate text-[12.5px] text-x-muted not-italic">
                  {unitOrType(b)} · #{b.lookupCode ?? '—'}
                </em>
              </Link>
              <StatusChip b={b} />
            </AgendaItem>
          ))}
          {active.length > 6 && <li className="px-1 text-[12.5px] text-x-muted">외 {active.length - 6}건 — 전체 보기</li>}
        </ul>
      )}
    </section>
  );
}

/** 레퍼런스 .agenda li — 연회색 줄 + 왼쪽 색 띠 */
function AgendaItem({ i, color, children }: { i: number; color: string; children: ReactNode }) {
  return (
    <li
      className={cx(
        "relative flex items-center gap-2.5 overflow-hidden rounded-[14px] bg-x-soft py-2.5 pr-2.5 pl-4 before:absolute before:top-[9px] before:bottom-[9px] before:left-0 before:w-1 before:rounded-r-[4px] before:bg-[var(--c)] before:content-['']",
        CRV,
      )}
      style={css({ '--i': i, '--c': color })}
    >
      {children}
    </li>
  );
}

/** 휴무 / 예약 잠금 — 스위치(바로 적용) + 메모(칸을 벗어나면 저장) */
function FlagRow({
  i,
  color,
  title,
  desc,
  on,
  savedNote,
  pending,
  onToggle,
  onNote,
}: {
  i: number;
  color: string;
  title: string;
  desc: string;
  on: boolean;
  savedNote: string;
  pending: boolean;
  onToggle: (on: boolean, note: string) => void;
  onNote: (note: string) => void;
}) {
  const [note, setNote] = useState(savedNote);
  return (
    <AgendaItem i={i} color={on ? color : 'var(--color-x-faint)'}>
      <span className="grid min-w-0 flex-1 gap-2">
        <span className="flex items-center justify-between gap-3">
          <span className="grid min-w-0">
            <strong className="text-sm font-medium">{title}</strong>
            <em className="text-[12px] leading-snug text-x-muted not-italic">{desc}</em>
          </span>
          <span className={cx(pending && 'pointer-events-none opacity-50')}>
            <Toggle on={on} onChange={(v) => onToggle(v, v ? note : '')} label={title} />
          </span>
        </span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => on && note !== savedNote && onNote(note)}
          placeholder={on ? '메모 (선택)' : '메모 (켤 때 함께 저장)'}
          aria-label={`${title} 메모`}
          className={cx(INPUT, 'h-9 rounded-xl bg-white text-[13px]')}
        />
      </span>
    </AgendaItem>
  );
}
