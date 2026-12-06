'use client';

/*
  Dashboard v21 공용 부품 — 레퍼런스 src/components/ui.jsx · src/lib/hooks.js 를 그대로 옮김(TSX).
  바뀐 점: Menu 항목에 href(페이지 이동) 지원, 아바타는 한글 이름 첫 글자.
*/

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { BTN, CIRCLE, MENU_ITEM, MENU_LI, POP, POP_ALIGN, POP_UP, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';

import { css, cx } from '@/components/admin1/v21/util';

export { css, cx };

const reducedMotion = () =>
  typeof window !== 'undefined' && (document.documentElement.dataset.motion === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/** 마지막 값에서 target 까지 숫자를 올린다(4차 감속). */
export function useCountUp(target: number, { duration = 1300, delay = 0 } = {}) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const instant = reducedMotion();
    const a = from.current;
    let raf = 0;
    let start: number | undefined;
    const step = (now: number) => {
      start ??= now;
      const t = instant ? 1 : Math.min(1, Math.max(0, (now - start - delay) / duration));
      const v = a + (target - a) * (1 - (1 - t) ** 4);
      from.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, delay]);
  return shown;
}

export function useToggle(initial = false) {
  const [open, setOpen] = useState(initial);
  const toggle = useCallback(() => setOpen((o) => !o), []);
  const close = useCallback(() => setOpen(false), []);
  return { open, toggle, close, setOpen };
}

export const full = (n: number) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 }).format(Math.round(n));

/** 1,240,000 → "124만" · 92,000 → "9,2만" · 9,000 → "9,000" (레퍼런스의 17,3K 처럼 소수점 쉼표) */
export function compactWon(n: number) {
  const a = Math.abs(n);
  if (a >= 1e8) return `${(n / 1e8).toFixed(1).replace(/\.0$/, '').replace('.', ',')}억`;
  if (a >= 1e5) return `${Math.round(n / 1e4)}만`;
  if (a >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, '').replace('.', ',')}만`;
  return full(n);
}

/** 숫자가 value 까지 올라간다. */
export function CountUp({ value, format = full, duration, delay, className }: { value: number; format?: (v: number) => string; duration?: number; delay?: number; className?: string }) {
  const shown = useCountUp(value, { duration, delay });
  return <span className={className}>{format(shown)}</span>;
}

/** .anchor 안에 붙는 팝오버. 바깥 클릭·Esc 로 닫힘 */
export function Popover({ open, onClose, align = 'right', up = false, className, children }: { open: boolean; onClose: () => void; align?: 'left' | 'right'; up?: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} className={cx(POP, POP_ALIGN[align], up && POP_UP, className)} role="dialog">
      {children}
    </div>
  );
}

export type MenuItem =
  | { divider: true }
  | { heading: string }
  | { label: string; icon?: string; onClick?: () => void; href?: string; external?: boolean; selected?: boolean; danger?: boolean; hint?: string };

export function Menu({ items, onDone }: { items: MenuItem[]; onDone?: () => void }) {
  return (
    <ul className="grid gap-0.5" role="menu">
      {items.map((it, j) => {
        if ('divider' in it) return <li key={`d${j}`} className="mx-2.5 my-1.5 h-px bg-x-line" role="separator" />;
        if ('heading' in it)
          return (
            <li key={`h${j}`} className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-[0.06em] uppercase text-x-muted">
              {it.heading}
            </li>
          );
        const inner = (
          <>
            {it.icon && <Icon name={it.icon} size={17} />}
            <span>{it.label}</span>
            {it.hint && <kbd className="font-[inherit] text-[11px] text-x-muted">{it.hint}</kbd>}
            {it.selected && <Icon name="check" size={16} />}
          </>
        );
        const cls = cx(MENU_ITEM, it.danger && 'text-x-red', it.selected && 'font-medium text-x-blue');
        return (
          <li key={it.label} className={MENU_LI} style={css({ '--i': j })}>
            {it.href ? (
              it.external ? (
                <a href={it.href} role="menuitem" className={cls} onClick={() => onDone?.()}>
                  {inner}
                </a>
              ) : (
                <Link href={it.href} role="menuitem" className={cls} onClick={() => onDone?.()}>
                  {inner}
                </Link>
              )
            ) : (
              <button
                type="button"
                role="menuitem"
                className={cls}
                onClick={() => {
                  it.onClick?.();
                  onDone?.();
                }}
              >
                {inner}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "Weekly ⌄" 같은 고르기: 알약(또는 알약 + 원) → 메뉴 */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  split = false,
  size = 'sm',
  align = 'right',
  label,
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  split?: boolean;
  size?: string;
  align?: 'left' | 'right';
  label?: string;
  className?: string;
}) {
  const d = useToggle();
  const current = options.find((o) => o.value === value) ?? options[0];
  const items: MenuItem[] = options.map((o) => ({ label: o.label, selected: o.value === value, onClick: () => onChange(o.value) }));
  return (
    <div className={cx('relative inline-flex items-center gap-1.5', className)}>
      <button type="button" className={cx(size === 'xs' ? BTN.xs : size === 'sm' ? BTN.sm : BTN.base, BTN.outline, BTN.inDrop, d.open && BTN.open)} onClick={d.toggle} aria-haspopup="menu" aria-expanded={d.open} aria-label={label}>
        {current.label}
        {!split && <Icon name="chevronDown" size={15} className={cx('[transition:transform_.35s_var(--ease-x-spring)]', d.open && '[transform:rotate(180deg)]')} />}
      </button>
      {split && (
        <button type="button" className={cx(CIRCLE.base, d.open && CIRCLE.open)} onClick={d.toggle} aria-label={label ?? '옵션 열기'}>
          <Icon name="chevronDown" size={18} className={cx('[transition:transform_.35s_var(--ease-x-spring)]', d.open && '[transform:rotate(180deg)]')} />
        </button>
      )}
      <Popover open={d.open} onClose={d.close} align={align}>
        <Menu items={items} onDone={d.close} />
      </Popover>
    </div>
  );
}

/** 미끄러지는 표시가 있는 세그먼트 */
export function Segmented<T extends string>({ items, value, onChange, label, size = 'md', className }: { items: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string; size?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const btn = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!ind.current) return;
    ind.current.style.opacity = btn ? '1' : '0';
    if (!btn) return;
    ind.current.style.width = `${btn.offsetWidth}px`;
    ind.current.style.transform = `translateX(${btn.offsetLeft}px)`;
  }, [value, items]);
  return (
    <div ref={ref} className={cx('relative inline-flex rounded-full bg-x-soft p-1', className)} role="tablist" aria-label={label}>
      <span ref={ind} className="absolute top-1 bottom-1 left-0 rounded-full bg-x-card shadow-[0_4px_12px_-6px_rgba(0,0,0,.3)] [transition:transform_.5s_var(--ease-x-spring),width_.4s_var(--ease-x)]" aria-hidden="true" />
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="tab"
          aria-selected={it.value === value}
          className={cx(
            'relative flex-1 rounded-full font-medium whitespace-nowrap [transition:color_.25s]',
            size === 'sm' ? 'h-[30px] px-3 text-[12.5px]' : 'h-9 px-4 text-[13.5px]',
            it.value === value ? 'text-x-ink' : 'text-x-muted',
          )}
          onClick={() => onChange(it.value)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={cx(
        "relative h-[27px] w-[46px] flex-none rounded-full [transition:background_.25s] after:absolute after:top-[3px] after:left-[3px] after:size-[21px] after:rounded-full after:bg-white after:shadow-[0_2px_6px_rgba(0,0,0,.18)] after:content-[''] after:[transition:transform_.4s_var(--ease-x-spring),width_.2s] active:after:w-[26px]",
        on ? 'bg-x-blue after:[transform:translateX(19px)] active:after:[transform:translateX(14px)]' : 'bg-x-soft-2',
      )}
      onClick={() => onChange(!on)}
    />
  );
}

export function Checkbox({ checked, onChange, label, children }: { checked: boolean; onChange: (v: boolean) => void; label?: string; children: ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-[13.5px]">
      <input type="checkbox" className="peer pointer-events-none absolute opacity-0" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
      <span className="grid size-5 place-items-center rounded-[7px] text-transparent shadow-[inset_0_0_0_1.5px_var(--color-x-faint)] [transition:background_.2s,box-shadow_.2s,transform_.35s_var(--ease-x-spring)] peer-checked:bg-x-blue peer-checked:text-white peer-checked:shadow-none peer-checked:[transform:scale(1.08)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-x-blue">
        <Icon name="check" size={13} stroke={2.6} />
      </span>
      {children}
    </label>
  );
}

/** 단어별로 내려앉는 제목 + 경로 + 버튼 */
export function PageHead({ title, crumbs = [], children }: { title: string; crumbs?: { label: string; href?: string }[]; children?: ReactNode }) {
  const words = title.split(' ');
  return (
    <header className="relative z-10 mb-3 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[26px] leading-[1.15] font-medium tracking-[-0.03em]" aria-label={title}>
          {words.map((w, i) => (
            <Fragment key={`${w}-${i}`}>
              <span className="inline-block animate-x-word-in [animation-delay:calc(var(--base,0ms)+var(--i)*80ms)]" style={css({ '--i': i })} aria-hidden="true">
                {w}
              </span>
              {i < words.length - 1 ? ' ' : ''}
            </Fragment>
          ))}
        </h1>
        {crumbs.length > 0 && (
          <p className={cx('mt-1.5 flex items-center gap-1.5 text-[13.5px] text-x-muted [&>span]:inline-flex [&>span]:items-center [&>span]:gap-1.5', RV)} style={css({ '--i': words.length })}>
            {crumbs.map((c, i) => (
              <span key={c.label}>
                {i > 0 && <Icon name="chevronRight" size={12} />}
                {c.href ? <Link href={c.href}>{c.label}</Link> : c.label}
              </span>
            ))}
          </p>
        )}
      </div>
      {children && (
        <div className={cx('flex flex-wrap items-center gap-2.5', RV)} style={css({ '--i': words.length + 1 })}>
          {children}
        </div>
      )}
    </header>
  );
}

const PALETTE = ['#1f4469', '#0f2a47', '#0e1a2b', '#3f6d9c', '#7f92a8'];

export function Avatar({ name, size = 44, className }: { name: string; size?: number; className?: string }) {
  const initials = name.trim().slice(0, 1) || ' · ';
  const color = PALETTE[[...name].reduce((h, ch) => h + ch.charCodeAt(0), 0) % PALETTE.length];
  return (
    <span
      className={cx(
        'inline-grid size-[var(--s)] flex-none place-items-center rounded-full bg-[var(--c)] text-[calc(var(--s)*0.36)] font-semibold text-white select-none',
        className,
      )}
      style={css({ '--s': `${size}px`, '--c': color })}
      title={name}
    >
      {initials}
    </span>
  );
}

export function Empty({ icon = 'search', title, text }: { icon?: string; title: string; text?: string }) {
  return (
    <div className={cx('grid justify-items-center gap-1.5 px-4 py-9 text-center', RV)}>
      <span className="mb-1 grid size-[54px] place-items-center rounded-[18px] bg-x-blue-bg text-x-blue">
        <Icon name={icon} size={22} />
      </span>
      <strong className="text-[15px] font-semibold">{title}</strong>
      {text && <p className="max-w-[280px] text-[13px] text-x-muted">{text}</p>}
    </div>
  );
}
