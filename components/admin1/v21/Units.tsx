'use client';

/*
  /admin1 유닛·점검 — Dashboard v21 pages/Savings.jsx 결(목표 카드 줄 → [큰 카드 | 피드]):
  상품 카드마다 유닛 칩(눌러 운영 중지·다시 운영, + 유닛 추가) + 오늘 운영/점검/철수 막대,
  아래 [점검 기간 등록(확인 → 걸린 예약 옮기기 → 다시 확인 → 잠그기) | 예정·진행 중 점검].
  동작은 기존 /admin/units(UnitsManager) 그대로 — CLAUDE.md §14 점검 흐름.
*/

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { BTN, CARD, CARD_HEAD, H3, LIFT, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { css, cx, Dropdown, Empty, PageHead } from '@/components/admin1/v21/ui';
import { confirmDialog, promptDialog } from '@/components/ui/Dialog';
import { DatePicker } from '@/components/ui/DatePicker';
import { moveUnitAction } from '@/lib/admin/actions';
import type { BlackoutRow, UnitRow } from '@/lib/admin/config';
import { addUnitAction, blackoutConflictsAction, createBlackoutAction, deleteBlackoutAction, setUnitActiveAction, type Conflict } from '@/lib/admin/config-actions';
import { statusBadge } from '@/lib/admin/labels';

const CARAVAN_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ICONS: Record<string, string> = { cabana: 'home', caravan: 'car', caravan_group: 'users' };
type Msg = { kind: 'error' | 'ok'; text: string } | null;

const md = (iso: string) => `${Number(iso.slice(5, 7))}.${Number(iso.slice(8))}`;
const range = (a: string, b: string) => (a === b ? md(a) : `${md(a)} ~ ${md(b)}`);

function Note({ msg, className }: { msg: Msg; className?: string }) {
  if (!msg) return null;
  return (
    <p
      role={msg.kind === 'error' ? 'alert' : 'status'}
      className={cx('rounded-[14px] px-3.5 py-2.5 text-[13px] [animation:x-rise_.35s_var(--ease-x)_both]', msg.kind === 'error' ? 'bg-x-red-bg text-x-red' : 'bg-x-blue-bg text-x-blue', className)}
    >
      {msg.text}
    </p>
  );
}

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => {
    setMsg(null);
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { kind: 'ok', text: ok } : { kind: 'error', text: r.error ?? '처리하지 못했습니다.' });
      router.refresh();
    });
  };
  return { pending, msg, act };
}

const FIELD = 'grid gap-1.5 text-[12.5px] font-medium text-x-muted';

export function Units1({ types, units, blackouts, today }: { types: { type: string; name: string }[]; units: UnitRow[]; blackouts: BlackoutRow[]; today: string }) {
  const unitsOf = (t: string) => units.filter((u) => u.type === t);
  const blackedToday = new Set(blackouts.filter((b) => b.from <= today && today <= b.to).map((b) => b.unitId));
  const scrollToForm = () => document.getElementById('blackout-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <>
      <PageHead title="유닛·점검" crumbs={[{ label: '개요', href: '/admin1' }, { label: '유닛·점검' }]}>
        <button type="button" className={cx(BTN.sm, BTN.blue)} onClick={scrollToForm}>
          <Icon name="settings" size={16} /> 점검 등록
        </button>
      </PageHead>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px] compact:gap-3.5">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-[18px] compact:gap-3.5 @min-[960px]/main:grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))] @max-[420px]/main:grid-cols-[minmax(0,1fr)]">
          {types.map((t, k) => (
            <TypeCard key={t.type} t={t} list={unitsOf(t.type)} blackedToday={blackedToday} d={`${k * 70}ms`} />
          ))}
        </div>
        <p className={cx('px-1 text-xs text-x-muted', RV)} style={css({ '--d': '200ms', '--i': 0 })}>
          유닛을 누르면 운영 중지(영구 철수)·다시 운영을 바꿉니다. 일시 점검은 아래 &lsquo;점검 기간 등록&rsquo;으로 — 재고 = 운영 중인 유닛 − 점검 중 유닛 − 배정된 예약.
        </p>

        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start gap-[18px] compact:gap-3.5 @max-[860px]/main:grid-cols-[minmax(0,1fr)]">
          <BlackoutForm types={types} units={units} today={today} />
          <BlackoutList blackouts={blackouts} today={today} />
        </div>
      </div>
    </>
  );
}

/** 상품 카드 — 레퍼런스 GoalCard 자리(아이콘·이름 · 큰 숫자 · 두 갈래 막대 · 범례 · 아래 버튼) */
function TypeCard({ t, list, blackedToday, d }: { t: { type: string; name: string }; list: UnitRow[]; blackedToday: Set<string>; d: string }) {
  const { pending, msg, act } = useAct();
  const active = list.filter((u) => u.isActive);
  const blacked = active.filter((u) => blackedToday.has(u.id)).length;
  const open = active.length - blacked;
  const retired = list.length - active.length;
  const total = list.length || 1;

  const nextLabel = () => {
    // 카라반은 알파벳(I·O 는 숫자 1·0 과 헷갈려 건너뜀) — '카라반 A' …
    if (t.type === 'caravan') {
      const used = new Set(list.map((u) => u.label.match(/\b([A-Z])$/)?.[1]));
      const next = [...CARAVAN_LETTERS].find((c) => !used.has(c));
      if (next) return `${t.name} ${next}`;
    }
    const max = Math.max(0, ...list.map((u) => Number(u.label.match(/(\d+)\s*호$/)?.[1] ?? 0)));
    return `${t.name} ${max + 1}호`;
  };

  return (
    <section className={cx(CARD, LIFT, 'flex flex-col gap-3.5')} style={css({ '--d': d })}>
      <header className={cx('flex items-center gap-3', RV)} style={css({ '--i': 0 })}>
        <span className="grid size-[42px] flex-none place-items-center rounded-[14px] bg-x-blue-bg text-x-blue">
          <Icon name={ICONS[t.type] ?? 'box'} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className={cx(H3, 'break-keep')}>{t.name}</h3>
          <p className="text-[13px] text-x-muted">유닛 {list.length}개</p>
        </div>
        <strong className="shrink-0 pl-1 text-[28px] leading-none font-medium tracking-[-0.035em] tabular-nums">
          {open}
          <span className="text-[15px] font-normal text-x-muted">/{list.length}</span>
        </strong>
      </header>

      {/* 오늘 운영 · 점검 · 철수 */}
      <div className={cx('flex h-2 gap-[3px] overflow-hidden rounded-full bg-x-soft', RV)} style={css({ '--i': 1 })} aria-label={`오늘 운영 ${open}, 점검 ${blacked}, 철수 ${retired}`}>
        {[
          { w: open, c: 'bg-x-blue' },
          { w: blacked, c: 'bg-x-amber' },
        ].map(
          (s, k) =>
            s.w > 0 && (
              <i
                key={k}
                className={cx('block h-full origin-left rounded-full [animation:x-grow-x_.9s_var(--ease-x)_both] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+500ms)] settled:[animation-delay:0ms]', s.c)}
                style={{ width: `${(s.w / total) * 100}%` }}
              />
            ),
        )}
      </div>
      <p className={cx('flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-x-muted', RV)} style={css({ '--i': 2 })}>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2 rounded-full bg-x-blue" /> 오늘 운영 {open}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2 rounded-full bg-x-amber" /> 점검 {blacked}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2 rounded-full bg-x-soft-2 shadow-[inset_0_0_0_1.5px_var(--color-x-faint)]" /> 철수 {retired}
        </span>
      </p>

      <ul className="flex flex-wrap gap-1.5">
        {list.map((u, k) => {
          const isBlacked = u.isActive && blackedToday.has(u.id);
          return (
            <li key={u.id} className="[animation:x-pop-in_.45s_var(--ease-x-spring)_both] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+420ms+var(--k)*18ms)] settled:[animation-delay:calc(var(--k)*8ms)]" style={css({ '--k': k })}>
              <button
                type="button"
                disabled={pending}
                title={isBlacked ? '오늘 점검 중' : u.isActive ? '운영 중 — 눌러서 운영 중지' : '철수 — 눌러서 다시 운영'}
                onClick={async () =>
                  (await confirmDialog(u.isActive ? `${u.label}을(를) 운영에서 뺄까요?\n영구 철수입니다. 일시 점검은 '점검 기간 등록'으로 하세요.` : `${u.label}을(를) 다시 운영할까요?`, {
                    confirmLabel: u.isActive ? '운영 중지' : '다시 운영',
                    danger: u.isActive,
                  })) && act(() => setUnitActiveAction(u.id, !u.isActive), u.isActive ? `${u.label} 운영 중지` : `${u.label} 다시 운영`)
                }
                className={cx(
                  'h-[34px] min-w-[42px] rounded-xl px-2.5 text-[13px] font-medium tabular-nums [transition:background_.2s,box-shadow_.2s,transform_.3s_var(--ease-x-spring)] hover:[transform:translateY(-2px)] active:[transform:scale(.94)] disabled:opacity-60',
                  u.isActive ? 'bg-x-soft text-x-ink hover:bg-x-soft-2' : 'bg-transparent text-x-faint line-through shadow-[inset_0_0_0_1px_var(--color-x-faint)]',
                  isBlacked && 'bg-x-amber-bg text-[#8a6100] hover:bg-x-amber-bg shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--color-x-amber)_55%,transparent)]',
                )}
              >
                {u.label.replace(`${t.name} `, '')}
              </button>
            </li>
          );
        })}
        <li className="[animation:x-pop-in_.45s_var(--ease-x-spring)_both] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+420ms+var(--k)*18ms)] settled:[animation-delay:0ms]" style={css({ '--k': list.length })}>
          <button
            type="button"
            disabled={pending}
            onClick={async () => {
              const label = await promptDialog('새 유닛 이름', nextLabel(), { confirmLabel: '추가' });
              if (label) act(() => addUnitAction(t.type, label), `${label} 추가`);
            }}
            className="inline-flex h-[34px] items-center gap-1 rounded-xl bg-x-blue-bg px-2.5 text-[13px] font-medium text-x-blue [transition:background_.2s,transform_.3s_var(--ease-x-spring)] hover:bg-[color-mix(in_srgb,var(--color-x-blue-bg)_60%,var(--color-x-blue-soft))] active:[transform:scale(.94)]"
          >
            <Icon name="plus" size={14} stroke={2.2} /> 추가
          </button>
        </li>
      </ul>
      <Note msg={msg} />
    </section>
  );
}

/** 점검 기간 등록 — 확인 → 걸린 예약 옮기기 → 다시 확인(0건) → 잠그기 */
function BlackoutForm({ types, units, today }: { types: { type: string; name: string }[]; units: UnitRow[]; today: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [bType, setBType] = useState(types[0]?.type ?? '');
  const [bUnit, setBUnit] = useState('');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState('');
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const reset = () => setConflicts(null);

  function check() {
    setMsg(null);
    start(async () => {
      const r = await blackoutConflictsAction(bUnit, from, to);
      if (!r.ok) return setMsg({ kind: 'error', text: r.error });
      setConflicts(r.data ?? []);
    });
  }
  function lock() {
    setMsg(null);
    start(async () => {
      const r = await createBlackoutAction(bUnit, from, to, reason);
      if (!r.ok) return setMsg({ kind: 'error', text: r.error ?? '등록하지 못했습니다.' });
      setConflicts(null);
      setReason('');
      setMsg({ kind: 'ok', text: '점검 기간을 등록했습니다.' });
      router.refresh();
    });
  }

  const unitOptions = units.filter((u) => u.type === bType && u.isActive).map((u) => ({ value: u.id, label: u.label }));
  const steps = [
    { label: '유닛·기간', done: !!bUnit },
    { label: '예약 확인', done: conflicts !== null && conflicts.length === 0 },
    { label: '잠그기', done: false },
  ];

  return (
    <section id="blackout-form" className={cx(CARD, 'scroll-mt-4')} style={css({ '--d': '280ms' })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <div>
          <h3 className={H3}>점검 기간 등록</h3>
          <p className="mt-0.5 text-[13px] text-x-muted">기간 동안 배정·판매에서 빠집니다. 걸린 예약은 먼저 다른 유닛으로 옮겨야 잠글 수 있습니다.</p>
        </div>
      </header>

      <ol className={cx('mt-4 flex flex-wrap gap-1.5', RV)} style={css({ '--i': 1 })}>
        {steps.map((s, k) => (
          <li key={s.label} className={cx('inline-flex h-7 items-center gap-1.5 rounded-full pr-3 pl-1 text-[12.5px] font-medium [transition:background_.25s,color_.25s]', s.done ? 'bg-x-blue text-white' : 'bg-x-soft text-x-muted')}>
            <span className={cx('grid size-5 place-items-center rounded-full text-[11px]', s.done ? 'bg-white/20' : 'bg-white')}>{s.done ? <Icon name="check" size={12} stroke={2.6} /> : k + 1}</span>
            {s.label}
          </li>
        ))}
      </ol>

      <div className={cx('relative z-[3] mt-4 grid grid-cols-2 gap-3 @min-[760px]/main:grid-cols-[auto_auto_minmax(0,1fr)_minmax(0,1fr)] @max-[420px]/main:grid-cols-1', RV)} style={css({ '--i': 2 })}>
        <div className={FIELD}>
          상품
          <Dropdown
            value={bType}
            options={types.map((t) => ({ value: t.type, label: t.name }))}
            onChange={(v) => {
              setBType(v);
              setBUnit('');
              reset();
            }}
            label="상품"
            align="left"
            className="w-full"
          />
        </div>
        <div className={FIELD}>
          유닛
          <Dropdown
            value={bUnit}
            options={[{ value: '', label: '선택' }, ...unitOptions]}
            onChange={(v) => {
              setBUnit(v);
              reset();
            }}
            label="유닛"
            align="left"
            className="w-full"
          />
        </div>
        <label className={FIELD}>
          시작
          <DatePicker
            min={today}
            value={from}
            onChange={(v) => {
              setFrom(v);
              if (v > to) setTo(v);
              reset();
            }}
          />
        </label>
        <label className={FIELD}>
          끝
          <DatePicker
            min={from}
            value={to}
            onChange={(v) => {
              setTo(v);
              reset();
            }}
          />
        </label>
      </div>
      <div className={cx('mt-3 flex flex-wrap gap-2', RV)} style={css({ '--i': 3 })}>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="사유 (선택) — 예: 난방 점검"
          aria-label="사유"
          className="h-[38px] min-w-0 flex-1 basis-[220px] rounded-full bg-x-soft px-4 text-[13.5px] outline-none [transition:box-shadow_.2s,background_.2s] placeholder:text-x-muted focus:bg-white focus:shadow-[inset_0_0_0_1.5px_var(--color-x-blue)]"
        />
        <button type="button" className={cx(BTN.sm, BTN.solid)} disabled={pending || !bUnit} onClick={check}>
          <Icon name="search" size={15} /> {conflicts ? '다시 확인' : '예약 확인'}
        </button>
      </div>

      {conflicts && conflicts.length > 0 && (
        <div className="mt-4 rounded-[18px] bg-x-amber-bg p-4 [animation:x-rise_.4s_var(--ease-x)_both]">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#8a6100]">
            <Icon name="alert" size={17} /> 이 기간에 배정된 예약 {conflicts.length}건 — 다른 유닛으로 옮긴 뒤 다시 확인하세요
          </p>
          <ul className="mt-3 grid gap-2">
            {conflicts.map((c, k) => (
              <ConflictRow key={c.bookingId} c={c} i={k} onMoved={check} />
            ))}
          </ul>
        </div>
      )}
      {conflicts && conflicts.length === 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-x-blue-bg p-4 [animation:x-rise_.4s_var(--ease-x)_both]">
          <p className="flex items-center gap-2 text-sm text-x-blue">
            <Icon name="check" size={17} stroke={2.4} /> 걸리는 예약이 없습니다. {units.find((u) => u.id === bUnit)?.label} · {range(from, to)} 점검을 잠글 수 있습니다.
          </p>
          <button type="button" className={cx(BTN.sm, BTN.blue)} disabled={pending} onClick={lock}>
            <Icon name="lock" size={15} /> 점검 잠그기
          </button>
        </div>
      )}
      <Note msg={msg} className="mt-3" />
    </section>
  );
}

function ConflictRow({ c, i, onMoved }: { c: Conflict; i: number; onMoved: () => void }) {
  const [pending, start] = useTransition();
  const [unit, setUnit] = useState('');
  const [err, setErr] = useState('');
  const s = statusBadge({ status: c.status });
  return (
    <li className="relative flex flex-wrap items-center gap-2 rounded-[14px] bg-white p-2.5 pl-3.5 text-sm [animation:x-rise_.35s_var(--ease-x)_both] has-[[aria-expanded=true]]:z-10" style={{ animationDelay: `${i * 40}ms` }}>
      <span className="grid min-w-0 flex-1">
        <strong className="truncate font-medium">{c.guestName}</strong>
        <em className="text-[12.5px] text-x-muted not-italic tabular-nums">
          {md(c.date)} · {s.label}
        </em>
      </span>
      {c.freeUnits.length ? (
        <>
          <Dropdown value={unit} options={[{ value: '', label: '빈 유닛 선택' }, ...c.freeUnits.map((u) => ({ value: u.id, label: u.label }))]} onChange={setUnit} label="옮길 유닛" />
          <button
            type="button"
            className={cx(BTN.sm, BTN.solid)}
            disabled={pending || !unit}
            onClick={() =>
              start(async () => {
                const r = await moveUnitAction(c.bookingId, unit, null);
                if (!r.ok) setErr(r.error ?? '옮기지 못했습니다.');
                else onMoved();
              })
            }
          >
            옮기기
          </button>
        </>
      ) : (
        <span className="text-[13px] text-x-red">그날 빈 유닛 없음</span>
      )}
      {err && <span className="w-full text-xs text-x-red">{err}</span>}
    </li>
  );
}

/** 예정·진행 중 점검 — 레퍼런스 Activity 피드 자리 */
function BlackoutList({ blackouts, today }: { blackouts: BlackoutRow[]; today: string }) {
  const { pending, msg, act } = useAct();
  return (
    <section className={CARD} style={css({ '--d': '350ms' })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <div>
          <h3 className={H3}>예정·진행 중 점검</h3>
          <p className="mt-0.5 text-[13px] text-x-muted">{blackouts.length}건</p>
        </div>
      </header>
      {blackouts.length === 0 ? (
        <Empty icon="check" title="점검 일정이 없습니다" />
      ) : (
        <ul className="mt-3 grid gap-2">
          {blackouts.map((b, k) => {
            const now = b.from <= today;
            return (
              <li
                key={b.id}
                className={cx(
                  "relative flex items-center gap-2.5 overflow-hidden rounded-[14px] bg-x-soft py-2.5 pr-2.5 pl-4 before:absolute before:top-[9px] before:bottom-[9px] before:left-0 before:w-1 before:rounded-r-[4px] before:bg-[var(--c)] before:content-['']",
                  RV,
                )}
                style={css({ '--i': k + 1, '--c': now ? 'var(--color-x-amber)' : 'var(--color-x-blue-soft)' })}
              >
                <span className="grid min-w-0 flex-1">
                  <strong className="truncate text-sm font-medium">
                    {b.unitLabel}
                    {now && <span className="ml-1.5 text-xs font-semibold text-[#8a6100]">진행 중</span>}
                  </strong>
                  <em className="truncate text-[12.5px] text-x-muted not-italic tabular-nums">
                    {range(b.from, b.to)}
                    {b.reason ? ` · ${b.reason}` : ''}
                  </em>
                </span>
                <button
                  type="button"
                  disabled={pending}
                  className={cx(BTN.xs, BTN.danger)}
                  onClick={async () => (await confirmDialog(`${b.unitLabel} 점검(${b.from} ~ ${b.to})을 풀까요?`, { confirmLabel: '점검 풀기' })) && act(() => deleteBlackoutAction(b.id), '점검을 풀었습니다.')}
                >
                  풀기
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Note msg={msg} className="mt-3" />
    </section>
  );
}
