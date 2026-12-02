'use client';

/*
  /admin1 유닛·점검 — 태블릿에서 누르기 좋게(2026-12-02 개편).
  유닛을 줄로: 카라반 A~J / 특수 S1·S2 / 카바나 1~14 / 카바나 15~ / 단체카라반 (운영자 지정 순서).
  칸 = 색을 채운 세로 칸(운영 = 옅은 남색 · 오늘 점검 = 호박색 빗금 · 철수 = 점선, 예정된 점검 = 점).
  유닛을 누르면 오른쪽에서 작업 시트(점검 등록 · 이 유닛 점검 일정 · 운영 중지/다시 운영).
  동작은 기존 /admin/units 그대로 — 점검 흐름(CLAUDE.md §14): 예약 확인 → 걸린 예약 빈 유닛으로 옮김 → 다시 확인(0건) → 잠그기.
*/

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition, type ReactNode } from 'react';

import { BTN, CARD, CARD_HEAD, CHIP, H3, LIFT, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { css, cx, Dropdown, PageHead } from '@/components/admin1/v21/ui';
import { confirmDialog, promptDialog } from '@/components/ui/Dialog';
import { DatePicker } from '@/components/ui/DatePicker';
import { moveUnitAction } from '@/lib/admin/actions';
import type { BlackoutRow, UnitRow } from '@/lib/admin/config';
import { addUnitAction, blackoutConflictsAction, createBlackoutAction, deleteBlackoutAction, setUnitActiveAction, type Conflict } from '@/lib/admin/config-actions';
import { statusBadge } from '@/lib/admin/labels';

const CARAVAN_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ICONS: Record<string, string> = { cabana: 'home', caravan: 'car', caravan_group: 'users', special: 'box' };
type Msg = { kind: 'error' | 'ok'; text: string } | null;
type Type = { type: string; name: string };

const md = (iso: string) => `${Number(iso.slice(5, 7))}.${Number(iso.slice(8))}`;
const range = (a: string, b: string) => (a === b ? md(a) : `${md(a)} ~ ${md(b)}`);
const short = (u: UnitRow, t: Type | undefined) => (t ? u.label.replace(`${t.name} `, '') : u.label);
/** 오늘 점검 — 호박색 빗금(장식 그라데이션이 아닌 상태 표시) */
const HATCH = 'bg-[repeating-linear-gradient(135deg,var(--color-x-amber-bg)_0_6px,color-mix(in_srgb,var(--color-x-amber)_26%,white)_6px_12px)]';

function Note({ msg, className }: { msg: Msg; className?: string }) {
  if (!msg) return null;
  return (
    <p
      role={msg.kind === 'error' ? 'alert' : 'status'}
      className={cx('rounded-2xl px-4 py-3 text-sm [animation:x-rise_.35s_var(--ease-x)_both]', msg.kind === 'error' ? 'bg-x-red-bg text-x-red' : 'bg-x-blue-bg text-x-blue', className)}
    >
      {msg.text}
    </p>
  );
}

/** 큰 버튼(태블릿 손가락 크기) */
const BIG_BTN = cx(BTN.base, 'h-12 px-5 text-[15px]');

export function Units1({ types, units, blackouts, today }: { types: Type[]; units: UnitRow[]; blackouts: BlackoutRow[]; today: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [focus, setFocus] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);

  const typeOf = (k: string) => types.find((x) => x.type === k);
  const blackedToday = new Set(blackouts.filter((b) => b.from <= today && today <= b.to).map((b) => b.unitId));
  const hasUpcoming = new Set(blackouts.filter((b) => b.from > today).map((b) => b.unitId));
  const unit = units.find((u) => u.id === sel) ?? null;

  // 운영자 지정 줄: 카라반 / 특수 / 카바나 1~14 / 카바나 15~ / 단체카라반 (그 밖의 상품은 뒤에)
  const unitsOf = (k: string) => units.filter((u) => u.type === k);
  const cabana = unitsOf('cabana');
  const rows: { key: string; label: string; list: UnitRow[] }[] = [
    { key: 'caravan', label: typeOf('caravan')?.name ?? '카라반', list: unitsOf('caravan') },
    { key: 'special', label: typeOf('special')?.name ?? '특수', list: unitsOf('special') },
    { key: 'cabana-1', label: `${typeOf('cabana')?.name ?? '카바나'} 1~${Math.min(14, cabana.length)}`, list: cabana.slice(0, 14) },
    { key: 'cabana-2', label: `${typeOf('cabana')?.name ?? '카바나'} 15~${cabana.length}`, list: cabana.slice(14) },
    { key: 'caravan_group', label: typeOf('caravan_group')?.name ?? '단체카라반', list: unitsOf('caravan_group') },
    ...types
      .filter((t) => !['caravan', 'special', 'cabana', 'caravan_group'].includes(t.type))
      .map((t) => ({ key: t.type, label: t.name, list: unitsOf(t.type) })),
  ].filter((r) => r.list.length > 0);
  // 넓은 화면: 가장 긴 줄(카바나 15~30 = 16칸)에 맞춰 칸 수를 맞춤 — 줄끼리 세로가 맞게
  const cols = Math.max(1, ...rows.map((r) => r.list.length));

  const stat = (k: string) => {
    const list = units.filter((u) => u.type === k);
    const active = list.filter((u) => u.isActive);
    const blacked = active.filter((u) => blackedToday.has(u.id)).length;
    return { total: list.length, open: active.length - blacked, blacked, retired: list.length - active.length };
  };

  const nextLabel = (t: Type) => {
    const list = units.filter((u) => u.type === t.type);
    // 카라반은 알파벳(I·O 는 숫자 1·0 과 헷갈려 건너뜀) — '카라반 A' …
    if (t.type === 'caravan') {
      const used = new Set(list.map((u) => u.label.match(/\b([A-Z])$/)?.[1]));
      const next = [...CARAVAN_LETTERS].find((c) => !used.has(c));
      if (next) return `${t.name} ${next}`;
    }
    if (t.type === 'special') return `S${list.length + 1}`;
    const max = Math.max(0, ...list.map((u) => Number(u.label.match(/(\d+)\s*호$/)?.[1] ?? 0)));
    return `${t.name} ${max + 1}호`;
  };
  const addUnit = async (t: Type) => {
    const label = await promptDialog(`새 ${t.name} 유닛 이름`, nextLabel(t), { confirmLabel: '추가' });
    if (!label) return;
    setMsg(null);
    start(async () => {
      const r = await addUnitAction(t.type, label);
      setMsg(r.ok ? { kind: 'ok', text: `${label} 추가` } : { kind: 'error', text: r.error ?? '추가하지 못했습니다.' });
      router.refresh();
    });
  };

  const tileClass = (u: UnitRow, isSel: boolean) =>
    cx(
      'relative grid h-full w-full place-items-center rounded-t-[14px] rounded-b-[7px] text-[13px] font-semibold tracking-[-0.03em] tabular-nums xl:text-[14px]',
      '[transition:background_.2s,color_.2s,box-shadow_.25s,opacity_.25s,transform_.35s_var(--ease-x-spring)] hover:[transform:translateY(-3px)] active:[transform:scale(.94)]',
      !u.isActive && 'bg-transparent text-x-faint line-through shadow-[inset_0_0_0_1.5px_var(--color-x-faint)] [outline:1.5px_dashed_transparent]',
      u.isActive && !blackedToday.has(u.id) && 'bg-x-blue-bg text-x-blue hover:bg-[color-mix(in_srgb,var(--color-x-blue-bg)_55%,var(--color-x-blue-soft))]',
      u.isActive && blackedToday.has(u.id) && cx(HATCH, 'text-[#7a5600] shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--color-x-amber)_55%,transparent)]'),
      isSel && 'bg-x-blue text-white shadow-[0_14px_24px_-12px_var(--color-x-blue)] [transform:translateY(-4px)] hover:bg-x-blue',
      focus && u.type !== focus && !isSel && 'opacity-25',
    );

  return (
    <>
      <PageHead title="유닛·점검" crumbs={[{ label: '개요', href: '/admin1' }, { label: '유닛·점검' }]} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px] compact:gap-3.5">
        {/* 상품 요약 — 누르면 아래 유닛 줄에서 그 상품만 강조 */}
        <div className="grid grid-cols-4 gap-[18px] compact:gap-3.5 @max-[900px]/main:grid-cols-2 @max-[420px]/main:grid-cols-1">
          {types.map((t, k) => {
            const s = stat(t.type);
            const on = focus === t.type;
            return (
              <section key={t.type} className={cx(CARD, LIFT, 'flex flex-col gap-3 px-5 py-[18px]', on && 'bg-x-blue text-white')} style={css({ '--d': `${k * 70}ms` })}>
                <button type="button" aria-pressed={on} onClick={() => setFocus(on ? null : t.type)} className={cx('flex items-center gap-3 text-left', RV)} style={css({ '--i': 0 })}>
                  <span className={cx('grid size-11 flex-none place-items-center rounded-full', on ? 'bg-white/20' : 'bg-x-soft')}>
                    <Icon name={ICONS[t.type] ?? 'box'} size={20} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-[16px] font-medium">{t.name}</strong>
                    <em className={cx('text-[12.5px] not-italic', on ? 'text-white/70' : 'text-x-muted')}>{on ? '아래에서 강조 중' : '눌러서 아래에서 강조'}</em>
                  </span>
                </button>
                <div className={cx('flex items-baseline gap-1.5', RV)} style={css({ '--i': 1 })}>
                  <strong className="text-[34px] leading-none font-medium tracking-[-0.04em] tabular-nums">{s.open}</strong>
                  <span className={cx('text-[14px]', on ? 'text-white/70' : 'text-x-muted')}>/ {s.total} 오늘 운영</span>
                </div>
                <div className={cx('mt-auto flex items-center justify-between gap-2', RV)} style={css({ '--i': 2 })}>
                  <span className={cx('text-[12.5px] tabular-nums', on ? 'text-white/70' : 'text-x-muted')}>
                    점검 {s.blacked} · 철수 {s.retired}
                  </span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => addUnit(t)}
                    className={cx(BTN.sm, 'h-10 px-3.5', on ? 'bg-white/15 text-white hover:bg-white/25' : BTN.soft)}
                    aria-label={`${t.name} 유닛 추가`}
                  >
                    <Icon name="plus" size={15} stroke={2.2} /> 추가
                  </button>
                </div>
              </section>
            );
          })}
        </div>
        <Note msg={msg} />

        {/* 유닛 줄 */}
        <section className={cx(CARD, 'px-5 py-5')} style={css({ '--d': '280ms' })}>
          <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
            <div>
              <h3 className={H3}>유닛</h3>
              <p className="mt-0.5 text-[13px] text-x-muted">유닛을 누르면 점검 등록·운영 중지</p>
            </div>
            <ul className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12.5px] text-x-muted">
              <li className="inline-flex items-center gap-1.5">
                <i className="h-3.5 w-2.5 rounded-t-[4px] rounded-b-[2px] bg-x-blue-bg shadow-[inset_0_0_0_1px_var(--color-x-blue-soft)]" /> 운영
              </li>
              <li className="inline-flex items-center gap-1.5">
                <i className={cx('h-3.5 w-2.5 rounded-t-[4px] rounded-b-[2px]', HATCH)} /> 오늘 점검
              </li>
              <li className="inline-flex items-center gap-1.5">
                <i className="h-3.5 w-2.5 rounded-t-[4px] rounded-b-[2px] shadow-[inset_0_0_0_1.5px_var(--color-x-faint)]" /> 철수
              </li>
              <li className="inline-flex items-center gap-1.5">
                <i className="size-2 rounded-full bg-x-amber" /> 예정된 점검
              </li>
            </ul>
          </header>

          <div className="mt-5 grid gap-4 @min-[760px]/main:gap-3">
            {rows.map((r, ri) => (
              <div key={r.key} className="grid gap-2 @min-[760px]/main:grid-cols-[112px_minmax(0,1fr)] @min-[760px]/main:items-center @min-[760px]/main:gap-4">
                <p className={cx('text-[14px] font-medium text-x-ink-2', RV)} style={css({ '--i': ri + 1 })}>
                  {r.label}
                </p>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(60px,1fr))] gap-2 @min-[760px]/main:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={css({ '--n': cols })}>
                  {r.list.map((u, k) => {
                    const isSel = u.id === sel;
                    return (
                      <li
                        key={u.id}
                        className="h-[76px] [animation:x-rise_.55s_var(--ease-x)_both] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+360ms+var(--w)*22ms)] settled:[animation-delay:calc(var(--w)*8ms)]"
                        style={css({ '--w': ri * 3 + k })}
                      >
                        <button
                          type="button"
                          onClick={() => setSel(u.id)}
                          title={`${u.label}${!u.isActive ? ' · 철수' : blackedToday.has(u.id) ? ' · 오늘 점검' : ''}`}
                          aria-label={`${u.label}${!u.isActive ? ' 철수' : blackedToday.has(u.id) ? ' 오늘 점검' : ''}`}
                          className="h-full w-full p-0"
                        >
                          <span className={tileClass(u, isSel)}>
                            {short(u, typeOf(u.type))}
                            {hasUpcoming.has(u.id) && !isSel && <i className="absolute top-1.5 right-1.5 size-2 rounded-full bg-x-amber" aria-hidden />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <p className={cx('px-1 text-[13px] text-x-muted', RV)} style={css({ '--d': '320ms', '--i': 0 })}>
          재고 = 운영 중인 유닛 − 점검 중 유닛 − 배정된 예약. 일시적으로 뺄 때는 점검 기간, 영구히 뺄 때는 운영 중지(철수).
        </p>

        <AllBlackouts blackouts={blackouts} today={today} onPick={setSel} />
      </div>

      {unit && (
        <Sheet onClose={() => setSel(null)}>
          <UnitPanel key={unit.id} unit={unit} t={typeOf(unit.type)} blackouts={blackouts.filter((b) => b.unitId === unit.id)} today={today} onClose={() => setSel(null)} />
        </Sheet>
      )}
    </>
  );
}

/** 오른쪽에서 밀려 나오는 작업 시트(폰은 화면 가득) */
function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[role="alertdialog"],[role="dialog"][aria-modal="true"]') && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80]">
      <button type="button" aria-label="닫기" onClick={onClose} className="absolute inset-0 bg-[rgba(14,26,43,.26)] [animation:x-fade-in_.3s_var(--ease-x)_both]" />
      <aside
        role="dialog"
        aria-label="유닛 작업"
        className="absolute top-3 right-3 bottom-3 w-[min(460px,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-[28px] bg-x-card px-6 py-6 shadow-x-pop [animation:x-sheet-in_.45s_var(--ease-x)_both] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </aside>
    </div>
  );
}

/** 점검 일정 한 줄(왼쪽 색 띠) */
function BlackoutItem({ b, today, i, onPick, action }: { b: BlackoutRow; today: string; i: number; onPick?: () => void; action?: ReactNode }) {
  const now = b.from <= today;
  const body = (
    <span className="grid min-w-0 flex-1 text-left">
      <strong className="truncate text-[15px] font-medium">
        {b.unitLabel}
        {now && <span className="ml-2 text-[13px] font-semibold text-[#8a6100]">진행 중</span>}
      </strong>
      <em className="truncate text-[13px] text-x-muted not-italic tabular-nums">
        {range(b.from, b.to)}
        {b.reason ? ` · ${b.reason}` : ''}
      </em>
    </span>
  );
  return (
    <li
      className={cx(
        "relative flex min-h-[60px] items-center gap-3 overflow-hidden rounded-2xl bg-x-soft py-2.5 pr-3 pl-5 before:absolute before:top-3 before:bottom-3 before:left-0 before:w-1 before:rounded-r-[4px] before:bg-[var(--c)] before:content-['']",
        RV,
      )}
      style={css({ '--i': i, '--c': now ? 'var(--color-x-amber)' : 'var(--color-x-blue-soft)' })}
    >
      {onPick ? (
        <button type="button" onClick={onPick} className="flex min-h-11 min-w-0 flex-1 items-center gap-2">
          {body}
          <Icon name="chevronRight" size={18} className="flex-none text-x-muted" />
        </button>
      ) : (
        body
      )}
      {action}
    </li>
  );
}

/** 전체 점검 일정 — 누르면 그 유닛 시트 */
function AllBlackouts({ blackouts, today, onPick }: { blackouts: BlackoutRow[]; today: string; onPick: (unitId: string) => void }) {
  return (
    <section className={cx(CARD, 'px-5 py-5')} style={css({ '--d': '360ms' })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <div>
          <h3 className={H3}>예정·진행 중 점검</h3>
          <p className="mt-0.5 text-sm text-x-muted">누르면 그 유닛 작업 화면</p>
        </div>
        <span className={CHIP.base}>{blackouts.length}</span>
      </header>
      {blackouts.length ? (
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2">
          {blackouts.map((b, k) => (
            <BlackoutItem key={b.id} b={b} today={today} i={k + 1} onPick={() => onPick(b.unitId)} />
          ))}
        </ul>
      ) : (
        <p className={cx('mt-4 rounded-2xl bg-x-soft px-5 py-6 text-center text-sm text-x-muted', RV)} style={css({ '--i': 1 })}>
          점검 일정이 없습니다 · 유닛을 누르면 등록할 수 있습니다
        </p>
      )}
    </section>
  );
}

/** 고른 유닛 — 점검 등록 · 이 유닛 점검 일정 · 운영 중지/다시 운영 */
function UnitPanel({ unit, t, blackouts, today, onClose }: { unit: UnitRow; t: Type | undefined; blackouts: BlackoutRow[]; today: string; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState('');
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const reset = () => setConflicts(null);
  const now = blackouts.find((b) => b.from <= today);

  function check() {
    setMsg(null);
    start(async () => {
      const r = await blackoutConflictsAction(unit.id, from, to);
      if (!r.ok) return setMsg({ kind: 'error', text: r.error });
      setConflicts(r.data ?? []);
    });
  }
  function lock() {
    setMsg(null);
    start(async () => {
      const r = await createBlackoutAction(unit.id, from, to, reason);
      if (!r.ok) return setMsg({ kind: 'error', text: r.error ?? '등록하지 못했습니다.' });
      setConflicts(null);
      setReason('');
      setMsg({ kind: 'ok', text: `${unit.label} · ${range(from, to)} 점검을 등록했습니다.` });
      router.refresh();
    });
  }
  async function unlock(b: BlackoutRow) {
    if (!(await confirmDialog(`${b.unitLabel} 점검(${b.from} ~ ${b.to})을 풀까요?`, { confirmLabel: '점검 풀기' }))) return;
    setMsg(null);
    start(async () => {
      const r = await deleteBlackoutAction(b.id);
      setMsg(r.ok ? { kind: 'ok', text: '점검을 풀었습니다.' } : { kind: 'error', text: r.error ?? '풀지 못했습니다.' });
      router.refresh();
    });
  }
  async function toggleActive() {
    const ok = await confirmDialog(unit.isActive ? `${unit.label}을(를) 운영에서 뺄까요?\n영구 철수입니다. 일시적으로 뺄 때는 '점검 기간 등록'을 쓰세요.` : `${unit.label}을(를) 다시 운영할까요?`, {
      confirmLabel: unit.isActive ? '운영 중지' : '다시 운영',
      danger: unit.isActive,
    });
    if (!ok) return;
    setMsg(null);
    start(async () => {
      const r = await setUnitActiveAction(unit.id, !unit.isActive);
      setMsg(r.ok ? { kind: 'ok', text: unit.isActive ? `${unit.label} 운영 중지` : `${unit.label} 다시 운영` } : { kind: 'error', text: r.error ?? '처리하지 못했습니다.' });
      router.refresh();
    });
  }

  // 시트 안 차례 등장(시트가 열릴 때마다)
  const SRV = '[animation:x-rise_.45s_var(--ease-x)_both] [animation-delay:calc(120ms+var(--i,0)*50ms)]';

  return (
    <>
      <div className={cx('flex items-start gap-3', SRV)} style={css({ '--i': 0 })}>
        <span
          className={cx(
            'grid size-16 flex-none place-items-center rounded-t-[20px] rounded-b-[10px] text-[19px] font-semibold',
            !unit.isActive ? 'text-x-faint shadow-[inset_0_0_0_1.5px_var(--color-x-faint)]' : now ? cx(HATCH, 'text-[#7a5600]') : 'bg-x-blue text-white',
          )}
        >
          {short(unit, t)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[24px] leading-tight font-medium tracking-[-0.02em]">{unit.label}</h3>
          <span className={cx('mt-1.5', !unit.isActive ? CHIP.base : now ? CHIP.amber : CHIP.green)}>{!unit.isActive ? '철수' : now ? '오늘 점검 중' : '운영 중'}</span>
        </div>
        <button type="button" onClick={onClose} className="grid size-11 flex-none place-items-center rounded-full bg-x-soft [transition:background_.2s] hover:bg-x-soft-2" aria-label="닫기">
          <Icon name="x" size={18} />
        </button>
      </div>

      {unit.isActive && (
        <>
          <h4 className={cx('mt-7 text-[16px] font-semibold', SRV)} style={css({ '--i': 1 })}>
            점검 기간 등록
          </h4>
          <p className={cx('mt-1 text-[13px] text-x-muted', SRV)} style={css({ '--i': 1 })}>
            기간 동안 배정·판매에서 빠집니다. 걸린 예약은 먼저 다른 유닛으로 옮겨야 잠글 수 있습니다.
          </p>
          <div className={cx('relative z-[3] mt-3 grid grid-cols-2 gap-2.5', SRV)} style={css({ '--i': 2 })}>
            <label className="grid gap-1.5 text-[13px] font-medium text-x-muted">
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
            <label className="grid gap-1.5 text-[13px] font-medium text-x-muted">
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
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="사유 (선택) — 예: 난방 점검"
            aria-label="사유"
            className={cx(
              'mt-2.5 h-12 w-full rounded-2xl bg-x-soft px-4 text-[15px] outline-none [transition:box-shadow_.2s,background_.2s] placeholder:text-x-muted focus:bg-white focus:shadow-[inset_0_0_0_1.5px_var(--color-x-blue)]',
              SRV,
            )}
            style={css({ '--i': 3 })}
          />

          {conflicts === null || conflicts.length > 0 ? (
            <button type="button" className={cx(BIG_BTN, BTN.solid, 'mt-3 w-full', SRV)} style={css({ '--i': 4 })} disabled={pending} onClick={check}>
              <Icon name="search" size={17} /> {conflicts ? '다시 확인' : '걸린 예약 확인'}
            </button>
          ) : (
            <div className="mt-3 grid gap-2.5 rounded-2xl bg-x-blue-bg p-4 [animation:x-rise_.4s_var(--ease-x)_both]">
              <p className="flex items-center gap-2 text-[15px] text-x-blue">
                <Icon name="check" size={18} stroke={2.4} /> 걸리는 예약이 없습니다 · {range(from, to)}
              </p>
              <button type="button" className={cx(BIG_BTN, BTN.blue, 'w-full')} disabled={pending} onClick={lock}>
                <Icon name="lock" size={17} /> 점검 잠그기
              </button>
            </div>
          )}

          {conflicts && conflicts.length > 0 && (
            <div className="mt-3 rounded-2xl bg-x-amber-bg p-4 [animation:x-rise_.4s_var(--ease-x)_both]">
              <p className="flex items-center gap-2 text-[15px] font-semibold text-[#8a6100]">
                <Icon name="alert" size={18} /> 배정된 예약 {conflicts.length}건 — 옮긴 뒤 다시 확인
              </p>
              <ul className="mt-3 grid gap-2">
                {conflicts.map((c, k) => (
                  <ConflictRow key={c.bookingId} c={c} i={k} onMoved={check} />
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <Note msg={msg} className="mt-3" />

      {blackouts.length > 0 && (
        <>
          <h4 className={cx('mt-7 text-[16px] font-semibold', SRV)} style={css({ '--i': 5 })}>
            이 유닛 점검 일정 <span className="font-normal text-x-muted">{blackouts.length}</span>
          </h4>
          <ul className="mt-2.5 grid gap-2">
            {blackouts.map((b, k) => (
              <BlackoutItem
                key={b.id}
                b={b}
                today={today}
                i={k + 6}
                action={
                  <button type="button" disabled={pending} className={cx(BTN.sm, BTN.danger, 'h-11 px-4 text-sm')} onClick={() => unlock(b)}>
                    풀기
                  </button>
                }
              />
            ))}
          </ul>
        </>
      )}

      <div className={cx('mt-7 border-t border-x-line pt-5', SRV)} style={css({ '--i': 9 })}>
        <button type="button" disabled={pending} onClick={toggleActive} className={cx(BIG_BTN, 'w-full', unit.isActive ? 'bg-x-red-bg text-x-red hover:bg-[#fbdcdc]' : BTN.blue)}>
          <Icon name={unit.isActive ? 'minus' : 'plus'} size={17} stroke={2.2} /> {unit.isActive ? '운영 중지 (영구 철수)' : '다시 운영'}
        </button>
        <p className="mt-2 text-center text-[12.5px] text-x-muted">{unit.isActive ? '오늘 이후 배정된 예약이 있으면 막힙니다' : '다시 운영하면 바로 판매 재고에 들어갑니다'}</p>
      </div>
    </>
  );
}

function ConflictRow({ c, i, onMoved }: { c: Conflict; i: number; onMoved: () => void }) {
  const [pending, start] = useTransition();
  const [unit, setUnit] = useState('');
  const [err, setErr] = useState('');
  const s = statusBadge({ status: c.status });
  return (
    <li className="relative grid gap-2.5 rounded-2xl bg-white p-3.5 text-sm [animation:x-rise_.35s_var(--ease-x)_both] has-[[aria-expanded=true]]:z-10" style={{ animationDelay: `${i * 40}ms` }}>
      <span className="grid min-w-0">
        <strong className="truncate text-[15px] font-medium">{c.guestName}</strong>
        <em className="text-[13px] text-x-muted not-italic tabular-nums">
          {md(c.date)} · {s.label}
        </em>
      </span>
      {c.freeUnits.length ? (
        <div className="flex gap-2">
          <Dropdown
            value={unit}
            options={[{ value: '', label: '빈 유닛 선택' }, ...c.freeUnits.map((u) => ({ value: u.id, label: u.label }))]}
            onChange={setUnit}
            label="옮길 유닛"
            align="left"
            className="min-w-0 flex-1 [&>button]:h-11 [&>button]:w-full [&>button]:justify-between"
          />
          <button
            type="button"
            className={cx(BTN.sm, BTN.solid, 'h-11 px-5')}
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
        </div>
      ) : (
        <span className="text-[13px] text-x-red">그날 빈 유닛 없음</span>
      )}
      {err && <span className="text-xs text-x-red">{err}</span>}
    </li>
  );
}
