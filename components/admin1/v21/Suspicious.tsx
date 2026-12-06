'use client';

/*
  /admin1/suspicious 의심 예약(2026-12-06, 되팔이 방지) — 이번 시즌 ① 번호당 상한 초과 ② 같은 이름 · 여러 번호로 상한 초과.
  묶음마다 예약을 이용일 순으로 보여 주고, 줄을 누르면 예약 상세(취소 · 전액 환불)로. 자동으로 취소하지 않는다.
*/

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';

import { CARD, CARD_HEAD, CHIP, CIRCLE, H3, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { StatCard, StatusChip } from '@/components/admin1/v21/Bookings';
import { Avatar, css, cx, Empty, PageHead, Segmented } from '@/components/admin1/v21/ui';
import type { SuspiciousGroup } from '@/lib/admin/suspicious';
import { formatDateTimeKorean, formatPhone } from '@/lib/format';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const dateKo = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일 (${WEEK[new Date(`${iso}T00:00:00Z`).getUTCDay()]})`;
const dot = (iso: string) => `${iso.slice(0, 4)}.${iso.slice(5, 7)}.${iso.slice(8)}`;

const ROW =
  'grid grid-cols-[minmax(120px,1fr)_minmax(120px,1fr)_120px_120px_100px_108px] items-center gap-3.5 rounded-2xl px-3 py-[10px] ' +
  '@max-[900px]/main:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_110px_108px] @max-[900px]/main:[&>:nth-child(3)]:hidden @max-[900px]/main:[&>:nth-child(5)]:hidden ' +
  '@max-[600px]/main:grid-cols-[minmax(0,1fr)_auto] @max-[600px]/main:gap-y-1 @max-[600px]/main:[&>:nth-child(2)]:hidden @max-[600px]/main:[&>:nth-child(4)]:[grid-area:2/1]';

type Filter = 'all' | 'phone' | 'name';

export function Suspicious1({ groups, season, today, max }: { groups: SuspiciousGroup[]; season: { from: string; to: string }; today: string; max: number }) {
  const [filter, setFilter] = useState<Filter>('all');
  const phoneGroups = groups.filter((g) => g.kind === 'phone');
  const nameGroups = groups.filter((g) => g.kind === 'name');
  const shown = filter === 'all' ? groups : groups.filter((g) => g.kind === filter);
  const upcomingIds = new Set(groups.flatMap((g) => g.bookings.filter((b) => b.date >= today).map((b) => b.id)));

  return (
    <>
      <PageHead title="의심 예약" />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
        <div className="grid grid-cols-3 gap-[18px] @max-[900px]/main:grid-cols-2 @max-[420px]/main:grid-cols-1">
          <StatCard d="0ms" icon="alert" label="이용 전 의심 예약" value={upcomingIds.size} kind="count" note="아래 묶음에 걸린 예약 중 오늘 이후" tone="dark" />
          <StatCard d="70ms" icon="user" label={`한 번호로 ${max}건 넘게`} text={`${phoneGroups.length}개 번호`} note="상한 생기기 전에 잡힌 예약" />
          <StatCard d="140ms" icon="users" label="같은 이름 · 여러 번호" text={`${nameGroups.length}명`} note={`합쳐서 ${max}건 넘게 (동명이인일 수 있음)`} />
        </div>

        <section className={CARD} style={css({ '--d': '210ms' })}>
          <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
            <Segmented
              size="sm"
              label="의심 유형"
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'all', label: `전체 ${groups.length}` },
                { value: 'phone', label: `번호 초과 ${phoneGroups.length}` },
                { value: 'name', label: `이름 · 여러 번호 ${nameGroups.length}` },
              ]}
            />
          </header>
          <p className={cx('mx-0.5 mt-2.5 text-[12.5px] text-x-muted', RV)} style={css({ '--i': 0 })}>
            이번 시즌 {dot(season.from)} ~ {dot(season.to)} 이용 예약 중 확정 · 입실 · 퇴실만 셉니다(취소 · 환불 제외). 취소 여부는 예약 상세에서 판단해 처리하세요.
          </p>
          {shown.length === 0 && <Empty icon="shield" title="의심 예약이 없습니다" text={`이번 시즌에 한 번호 또는 같은 이름으로 ${max}건 넘게 잡힌 예약이 없습니다.`} />}
        </section>

        {shown.map((g, gi) => (
          <GroupCard key={`${g.kind}:${g.key}`} g={g} gi={gi} today={today} />
        ))}
      </div>
    </>
  );
}

/*
  묶음 카드 아코디언(2026-12-06) — 처음엔 접혀 머리(번호 · 이름 · 칩)만 보이고, 머리를 누르면 예약 줄이 펼쳐진다.
  요금 자물쇠 · 운영 설정과 같은 grid-rows 0fr→1fr + 줄마다 흐림이 걷히며 떠오름.
*/
const OPEN_EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]';

function GroupCard({ g, gi, today }: { g: SuspiciousGroup; gi: number; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className={CARD} style={css({ '--d': `${280 + Math.min(gi, 6) * 70}ms` })}>
      <button
        type="button"
        className={cx(CARD_HEAD, 'w-full cursor-pointer text-left', RV)}
        style={css({ '--i': 0 })}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={g.names[0] ?? '?'} size={42} />
          <span className="grid min-w-0">
            <strong className={cx(H3, 'truncate')}>{g.kind === 'phone' ? formatPhone(g.key) : g.names.join(' · ')}</strong>
            <span className="truncate text-[12.5px] text-x-muted">
              {g.kind === 'phone' ? `이름 ${g.names.join(' · ')}` : `번호 ${g.phones.map(formatPhone).join(' · ')}`}
            </span>
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={g.kind === 'phone' ? CHIP.red : CHIP.amber}>
            <Icon name={g.kind === 'phone' ? 'user' : 'users'} size={13} />
            {g.kind === 'phone' ? '번호 초과' : `번호 ${g.phones.length}개`}
          </span>
          <span className={CHIP.base}>시즌 {g.bookings.length}건</span>
          <span className={g.upcoming ? CHIP.solid : CHIP.base}>이용 전 {g.upcoming}건</span>
          <span className={cx(CIRCLE.base, CIRCLE.xs, CIRCLE.soft, 'ml-1')} aria-hidden>
            <Icon name="chevronDown" size={16} className={cx('[transition:transform_.5s]', OPEN_EASE, open && 'rotate-180')} />
          </span>
        </span>
      </button>

      <div id={id} className={cx('grid [transition:grid-template-rows_.9s]', OPEN_EASE, open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="-m-1 overflow-hidden p-1" inert={!open}>
          <div className="pt-3" role="table" aria-label="예약">
            {g.bookings.map((b, k) => {
              const past = b.date < today;
              return (
                <div
                  key={b.id}
                  className={cx(
                    ROW,
                    'cursor-pointer hover:bg-x-soft focus-visible:bg-x-soft [transition:background_.2s,opacity_.7s,transform_.7s,filter_.7s]',
                    OPEN_EASE,
                    open ? (past ? 'opacity-55' : 'opacity-100') + ' translate-y-0 blur-[0px]' : '-translate-y-1.5 opacity-0 blur-[3px]',
                  )}
                  role="row"
                  tabIndex={0}
                  style={{ transitionDelay: open ? `0ms, ${180 + Math.min(k, 10) * 60}ms, ${180 + Math.min(k, 10) * 60}ms, ${180 + Math.min(k, 10) * 60}ms` : '0ms' }}
                  onClick={() => router.push(`/admin1/bookings/${b.id}`)}
                  onKeyDown={(e) => e.key === 'Enter' && router.push(`/admin1/bookings/${b.id}`)}
                >
                  <span className="grid min-w-0" role="cell">
                    <strong className="truncate text-sm font-medium">{dateKo(b.date)}</strong>
                    <em className="truncate text-[12.5px] text-x-muted not-italic">{b.unitLabel ?? b.typeName}</em>
                  </span>
                  <span className="grid min-w-0" role="cell">
                    <strong className="truncate text-sm font-medium">
                      {b.guestName} #{b.lookupCode ?? '—'}
                    </strong>
                    <em className="truncate text-[12.5px] text-x-muted not-italic">{formatPhone(b.guestPhone)}</em>
                  </span>
                  <span role="cell" className="text-[13px] text-x-ink-2">
                    {formatDateTimeKorean(b.createdAt).slice(5)} 결제
                  </span>
                  <strong role="cell" className="truncate text-[14px] font-semibold tabular-nums">
                    ₩{b.amount.toLocaleString('ko-KR')}
                  </strong>
                  <span role="cell" className="text-[12.5px] text-x-muted">
                    {past ? '지난 이용' : '이용 전'}
                  </span>
                  <span role="cell" className="justify-self-end">
                    <StatusChip b={{ status: b.status, cancelError: null, refundMethod: null }} />
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
