'use client';

/*
  /admin1/suspicious 의심 예약(2026-12-06, 되팔이 방지) — lib/admin/suspicious.ts 의 덩어리를 보여 준다.
    확실        같은 번호(이름 바꿈 포함) · 번호 오타 · 같은 이름 연속 결제로 이어진 한 사람이 시즌 상한 초과
    동명이인 가능  이름만 같은 번호들을 합치면 상한 초과(흔한 이름일 수 있어 번호별로 나눠 보여 줌)
  정렬: 확실 먼저 → 이용 전 많은 순 → 시즌 건수 많은 순. 카드는 아코디언, 줄을 누르면 예약 상세(취소 · 전액 환불).
  자동으로 취소하지 않는다.
*/

import { useRouter } from 'next/navigation';
import { Fragment, useId, useState } from 'react';

import { CARD, CARD_HEAD, CHIP, CIRCLE, H3, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { StatCard, StatusChip } from '@/components/admin1/v21/Bookings';
import { Avatar, css, cx, Empty, PageHead, Segmented } from '@/components/admin1/v21/ui';
import type { SuspiciousGroup, SuspiciousReason } from '@/lib/admin/suspicious';
import { formatDateTimeKorean, formatPhone } from '@/lib/format';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const dateKo = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일 (${WEEK[new Date(`${iso}T00:00:00Z`).getUTCDay()]})`;
const dot = (iso: string) => `${iso.slice(0, 4)}.${iso.slice(5, 7)}.${iso.slice(8)}`;
/** 끝 4자리만 — 칩에서 짧게 */
const tail = (p: string) => p.slice(-4);

const ROW =
  'grid grid-cols-[minmax(120px,1fr)_minmax(120px,1fr)_120px_120px_100px_108px] items-center gap-3.5 rounded-2xl px-3 py-[10px] ' +
  '@max-[900px]/main:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_110px_108px] @max-[900px]/main:[&>:nth-child(3)]:hidden @max-[900px]/main:[&>:nth-child(5)]:hidden ' +
  '@max-[600px]/main:grid-cols-[minmax(0,1fr)_auto] @max-[600px]/main:gap-y-1 @max-[600px]/main:[&>:nth-child(2)]:hidden @max-[600px]/main:[&>:nth-child(4)]:[grid-area:2/1]';

/** 묶인 이유 칩 — 같은 종류는 한 칩으로 합침(여러 개면 개수로) */
export function reasonChips(reasons: SuspiciousReason[]): { cls: string; icon: string; text: string }[] {
  const of = <K extends SuspiciousReason['kind']>(k: K) => reasons.filter((r): r is Extract<SuspiciousReason, { kind: K }> => r.kind === k);
  const out: { cls: string; icon: string; text: string }[] = [];
  const over = of('over_phone');
  if (over.length === 1) out.push({ cls: CHIP.red, icon: 'user', text: `번호 ${tail(over[0].phone)} · ${over[0].count}건` });
  else if (over.length > 1) out.push({ cls: CHIP.red, icon: 'user', text: `상한 넘은 번호 ${over.length}개` });
  const rename = of('name_change');
  if (rename.length === 1) out.push({ cls: CHIP.red, icon: 'edit', text: `번호 ${tail(rename[0].phone)} · 이름 ${rename[0].names.length}개` });
  else if (rename.length > 1) out.push({ cls: CHIP.red, icon: 'edit', text: `이름 바꾼 번호 ${rename.length}개` });
  const typo = of('typo');
  if (typo.length === 1) out.push({ cls: CHIP.violet, icon: 'key', text: `번호 오타? ${tail(typo[0].a)} ↔ ${tail(typo[0].b)}` });
  else if (typo.length > 1) out.push({ cls: CHIP.violet, icon: 'key', text: `번호 오타? ${typo.length}쌍` });
  const burst = of('burst');
  if (burst.length) out.push({ cls: CHIP.violet, icon: 'clock', text: `${Math.min(...burst.map((b) => b.minutes))}분 간격 연속 결제` });
  for (const r of of('same_name')) out.push({ cls: CHIP.amber, icon: 'users', text: `같은 이름 · 번호 ${r.phones}개` });
  return out;
}

type Filter = 'all' | 'strong' | 'weak';

export function Suspicious1({
  groups,
  season,
  today,
  max,
  burstMinutes,
}: {
  groups: SuspiciousGroup[];
  season: { from: string; to: string };
  today: string;
  max: number;
  burstMinutes: number;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const strong = groups.filter((g) => g.strength === 'strong');
  const weak = groups.filter((g) => g.strength === 'weak');
  const shown = filter === 'all' ? groups : groups.filter((g) => g.strength === filter);
  const upcoming = strong.reduce((s, g) => s + g.upcoming, 0);

  return (
    <>
      <PageHead title="의심 예약" />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
        <div className="grid grid-cols-3 gap-[18px] @max-[900px]/main:grid-cols-2 @max-[420px]/main:grid-cols-1">
          <StatCard d="0ms" icon="alert" label="이용 전 의심 예약" value={upcoming} kind="count" note="확실 덩어리의 오늘 이후 예약" tone="dark" />
          <StatCard d="70ms" icon="user" label="확실" text={`${strong.length}명`} note={`같은 번호 · 번호 오타 · ${burstMinutes}분 안 연속 결제`} />
          <StatCard d="140ms" icon="users" label="동명이인 가능" text={`${weak.length}건`} note="이름만 같은 다른 번호 — 확인 필요" />
        </div>

        <section className={CARD} style={css({ '--d': '210ms' })}>
          <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
            <Segmented
              size="sm"
              label="의심 정도"
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'all', label: `전체 ${groups.length}` },
                { value: 'strong', label: `확실 ${strong.length}` },
                { value: 'weak', label: `동명이인 가능 ${weak.length}` },
              ]}
            />
          </header>
          <p className={cx('mx-0.5 mt-2.5 text-[12.5px] leading-relaxed text-x-muted', RV)} style={css({ '--i': 0 })}>
            이번 시즌 {dot(season.from)} ~ {dot(season.to)} 이용 예약 중 확정 · 입실 · 퇴실만 셉니다(취소 · 환불 제외). 한 사람으로 보이는 예약이 {max}건을 넘으면 나옵니다.
            <br />
            확실 = 같은 번호(이름을 바꿔도) · 같은 이름에 번호 한 자리 차이(오타) · 같은 이름이 다른 번호로 {burstMinutes}분 안에 결제. 동명이인 가능 = 이름만 같은 번호들로, 흔한 이름이면 다른 사람일 수 있습니다.
          </p>
          {shown.length === 0 && <Empty icon="shield" title="의심 예약이 없습니다" text={`이번 시즌에 한 사람으로 보이는 예약이 ${max}건을 넘은 경우가 없습니다.`} />}
        </section>

        {shown.map((g, gi) => (
          <GroupCard key={g.key} g={g} gi={gi} today={today} />
        ))}
      </div>
    </>
  );
}

/*
  덩어리 카드 아코디언(2026-12-06) — 처음엔 접혀 머리(이름 · 번호 · 이유 칩)만 보이고, 머리를 누르면 예약 줄이 펼쳐진다.
  번호가 여러 개면 번호마다 작은 제목을 두고 그 아래 예약(동명이인 가능은 특히 번호별로 따로 봐야 함).
  요금 자물쇠 · 운영 설정과 같은 grid-rows 0fr→1fr + 줄마다 흐림이 걷히며 떠오름.
*/
const OPEN_EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]';

function GroupCard({ g, gi, today }: { g: SuspiciousGroup; gi: number; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const id = useId();
  const weak = g.strength === 'weak';
  const multi = g.phones.length > 1;
  // 번호별로 나눔(번호 순서는 그 번호의 첫 이용일 순)
  const byPhone = g.phones
    .map((p) => ({ phone: p, list: g.bookings.filter((b) => b.guestPhone === p) }))
    .filter((x) => x.list.length)
    .sort((a, b) => a.list[0].date.localeCompare(b.list[0].date));
  let k = 0;
  const reveal = (i: number) => ({
    className: cx('[transition:opacity_.7s,transform_.7s,filter_.7s]', OPEN_EASE, open ? 'translate-y-0 blur-[0px]' : '-translate-y-1.5 opacity-0 blur-[3px]'),
    style: { transitionDelay: open ? `${180 + Math.min(i, 12) * 55}ms` : '0ms' },
  });

  return (
    <section className={cx(CARD, weak && 'bg-x-card/70')} style={css({ '--d': `${280 + Math.min(gi, 6) * 70}ms` })}>
      <button
        type="button"
        className={cx(CARD_HEAD, 'w-full cursor-pointer flex-nowrap items-start text-left @max-[700px]/main:flex-wrap', RV)}
        style={css({ '--i': 0 })}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={g.names[0] ?? '?'} size={42} className={weak ? 'opacity-60' : undefined} />
          <span className="grid min-w-0">
            <strong className={cx(H3, 'truncate')}>{g.names.join(' · ')}</strong>
            <span className="truncate text-[12.5px] text-x-muted">{g.phones.map(formatPhone).join(' · ')}</span>
          </span>
        </span>
        <span className="flex flex-wrap items-center justify-end gap-1.5">
          <span className={weak ? CHIP.amber : CHIP.red}>{weak ? '동명이인 가능' : '확실'}</span>
          {reasonChips(g.reasons).map((c, i) => {
            return (
              <span key={i} className={c.cls}>
                <Icon name={c.icon} size={13} />
                {c.text}
              </span>
            );
          })}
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
            {byPhone.map(({ phone, list }) => (
              <Fragment key={phone}>
                {multi && (
                  <p {...reveal(k++)} role="row">
                    <span role="cell" className="mt-2 mb-0.5 flex items-center gap-2 px-3 text-[12px] font-medium text-x-muted first:mt-0">
                      <Icon name="user" size={13} />
                      {formatPhone(phone)} · {list.length}건{weak && ' — 다른 사람일 수 있음'}
                    </span>
                  </p>
                )}
                {list.map((b) => {
                  const past = b.date < today;
                  const rv = reveal(k++);
                  return (
                    <div
                      key={b.id}
                      className={cx(ROW, 'cursor-pointer hover:bg-x-soft focus-visible:bg-x-soft', rv.className, open && (past ? 'opacity-55' : 'opacity-100'))}
                      role="row"
                      tabIndex={0}
                      style={rv.style}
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
              </Fragment>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
