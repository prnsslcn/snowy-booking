'use client';

/*
  /admin1 요금 — Dashboard v21 pages/Pocket.jsx 결(큰 금액 카드 → 옆 요약 → 아래 목록):
  상품 카드마다 주중 / 주말·공휴일·성수기 요금(바로 고쳐 저장, 확인 창), 아래 앞으로 14일 요금 미리보기와 주말 요금 규칙.
  저장은 기존 updatePricesAction 그대로. 주말 요금일 판정은 DB is_weekend_rate 와 같은 규칙
  (성수기 ∪ 금·토·일 ∪ 공휴일 ∪ 공휴일 전날)을 화면 미리보기용으로만 따라 한다 — 실제 금액은 서버가 계산.
*/

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';

import { useApp } from '@/components/admin1/v21/AppShell';
import { BTN, CARD, CARD_HEAD, CHIP, CIRCLE, H3, LIFT, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { css, cx, PageHead } from '@/components/admin1/v21/ui';
import { confirmDialog } from '@/components/ui/Dialog';
import { updatePricesAction } from '@/lib/admin/config-actions';

type Product = { type: string; name: string; weekday: number; weekend: number };
type Peak = { id: string; name: string; from: string; to: string };
type Holiday = { date: string; name: string; source: string };

const ICONS: Record<string, string> = { cabana: 'home', caravan: 'car', caravan_group: 'users' };
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const won = (v: number) => `₩${v.toLocaleString('ko-KR')}`;
const md = (iso: string) => `${Number(iso.slice(5, 7))}.${Number(iso.slice(8))}`;
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function Pricing1({ products, peaks, holidays, today }: { products: Product[]; peaks: Peak[]; holidays: Holiday[]; today: string }) {
  const hol = new Map(holidays.map((h) => [h.date, h.name]));
  /** 주말 요금 이유(없으면 주중) */
  const reason = (d: string): string | null => {
    const peak = peaks.find((p) => p.from <= d && d <= p.to);
    if (peak) return '성수기';
    if (hol.has(d)) return hol.get(d) ?? '공휴일';
    if (hol.has(addDays(d, 1))) return '공휴일 전날';
    const w = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (w === 0 || w === 5 || w === 6) return '주말';
    return null;
  };
  const days = Array.from({ length: 14 }, (_, k) => addDays(today, k));
  const upcomingPeaks = peaks.filter((p) => p.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  const nextHolidays = holidays.filter((h) => h.date >= today).slice(0, 4);

  return (
    <>
      <PageHead title="요금">
        <Link href="/admin1/settings" className={cx(BTN.sm, BTN.outline)}>
          <Icon name="calendar" size={16} /> 성수기·공휴일 설정
        </Link>
      </PageHead>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px] compact:gap-3.5">
        <div className="grid grid-cols-3 gap-[18px] compact:gap-3.5 @max-[900px]/main:grid-cols-[minmax(0,1fr)]">
          {products.map((p, k) => (
            <PriceCard key={p.type} p={p} d={`${k * 70}ms`} k={k} />
          ))}
        </div>

        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start gap-[18px] compact:gap-3.5 @max-[860px]/main:grid-cols-[minmax(0,1fr)]">
          {/* 앞으로 14일 */}
          <section className={CARD} style={css({ '--d': '230ms' })}>
            <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
              <div>
                <h3 className={H3}>앞으로 2주 요금</h3>
                <p className="mt-0.5 text-[13px] text-x-muted">
                  {md(days[0])} ~ {md(days[13])} · 지금 요금 기준
                </p>
              </div>
              <span className="flex gap-3 text-[12.5px] text-x-muted">
                <span className="inline-flex items-center gap-1.5">
                  <i className="size-2 rounded-full bg-x-soft-2" /> 주중
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <i className="size-2 rounded-full bg-x-blue" /> 주말 요금
                </span>
              </span>
            </header>
            <ul className="mt-4 grid grid-cols-7 gap-1.5 @max-[560px]/main:grid-cols-4">
              {days.map((d, k) => {
                const why = reason(d);
                const w = new Date(`${d}T00:00:00Z`).getUTCDay();
                return (
                  <li
                    key={d}
                    className={cx(
                      'flex min-w-0 flex-col gap-1 rounded-2xl p-2.5 [animation:x-rise_.35s_var(--ease-x)_backwards] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+300ms+var(--k)*25ms)] settled:[animation-delay:calc(var(--k)*15ms)]',
                      why ? 'bg-x-blue text-white' : 'bg-x-soft',
                      d === today && 'shadow-[inset_0_0_0_1.5px_var(--color-x-ink)]',
                      d === today && why && 'shadow-[inset_0_0_0_1.5px_white,0_0_0_1.5px_var(--color-x-blue)]',
                    )}
                    style={css({ '--k': k })}
                  >
                    <span className={cx('text-[11.5px]', why ? 'text-white/70' : 'text-x-muted')}>
                      {d === today ? '오늘' : WEEK[w]}
                    </span>
                    <strong className="text-[17px] leading-none font-semibold tabular-nums">{md(d)}</strong>
                    <span className={cx('truncate text-[11px]', why ? 'text-white/80' : 'text-x-muted')}>{why ?? '주중'}</span>
                  </li>
                );
              })}
            </ul>
            <ul className={cx('mt-4 grid gap-1', RV)} style={css({ '--i': 2 })}>
              {products.map((p) => (
                <li key={p.type} className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-[13.5px] hover:bg-x-soft">
                  <span>{p.name}</span>
                  <span className="text-x-muted tabular-nums">
                    주중 <b className="font-semibold text-x-ink">{won(p.weekday)}</b> · 주말 <b className="font-semibold text-x-ink">{won(p.weekend)}</b>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* 규칙 */}
          <section className={CARD} style={css({ '--d': '300ms' })}>
            <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
              <h3 className={H3}>주말 요금일</h3>
              <Link href="/admin1/settings" className={cx(CIRCLE.base, CIRCLE.sm, CIRCLE.go)} aria-label="성수기·공휴일 설정">
                <Icon name="arrowUpRight" size={17} />
              </Link>
            </header>
            <ul className="mt-3 grid gap-2">
              {['금·토·일', '공휴일과 그 전날', '성수기 기간은 매일'].map((t, k) => (
                <li key={t} className={cx('flex items-center gap-2.5 rounded-[14px] bg-x-soft px-3.5 py-2.5 text-sm', RV)} style={css({ '--i': k + 1 })}>
                  <Icon name="check" size={15} stroke={2.4} className="text-x-blue" />
                  {t}
                </li>
              ))}
            </ul>

            <p className={cx('mt-4 text-[12.5px] font-medium text-x-muted', RV)} style={css({ '--i': 4 })}>
              성수기
            </p>
            <ul className="mt-1.5 grid gap-1">
              {upcomingPeaks.length ? (
                upcomingPeaks.map((p, k) => (
                  <li key={p.id} className={cx('grid text-[13.5px]', RV)} style={css({ '--i': k + 5 })}>
                    <span>{p.name}</span>
                    <span className="text-[12.5px] text-x-muted tabular-nums">
                      {p.from.slice(0, 4)}.{md(p.from)} ~ {p.to.slice(0, 4)}.{md(p.to)}
                    </span>
                  </li>
                ))
              ) : (
                <li className="text-[13px] text-x-muted">등록된 성수기가 없습니다</li>
              )}
            </ul>

            <p className={cx('mt-4 text-[12.5px] font-medium text-x-muted', RV)} style={css({ '--i': 6 })}>
              다가오는 공휴일
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {nextHolidays.length ? (
                nextHolidays.map((h, k) => (
                  <li key={h.date} className={cx(CHIP.base, RV)} style={css({ '--i': k + 7 })}>
                    {md(h.date)} {h.name}
                  </li>
                ))
              ) : (
                <li className="text-[13px] text-x-muted">등록된 공휴일이 없습니다</li>
              )}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

/*
  잘못 누름 방지(2026-12-06): 요금 칸은 처음에 잠겨 접혀 있고, 가운데 자물쇠를 한 번 누르면 펼쳐진다.
  펼침은 손님 홈 상품 장 '자세히 보기'(components/site/Spaces.tsx Details, grill-booking FaqAccordion)와 같은
  아코디언 — grid-rows 0fr→1fr 로 높이를 열고, 안의 줄은 위에서부터 차례로 흐림이 걷히며 떠오른다.
  다시 누르면 접히며 저장 안 한 값은 되돌린다. 저장에 성공하면 다시 잠근다.
*/
const OPEN_EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]';
const rowIn = (open: boolean, i: number) => ({
  className: cx('[transition:opacity_.7s,transform_.7s,filter_.7s]', OPEN_EASE, open ? 'translate-y-0 opacity-100 blur-[0px]' : '-translate-y-1.5 opacity-0 blur-[3px]'),
  style: { transitionDelay: open ? `${180 + i * 70}ms` : '0ms' },
});

/**
 * 자물쇠 — 열리면 고리가 위로 들리고 오른쪽 다리가 몸통에서 빠진다(흔한 '열린 자물쇠' 모양).
 * 두 모양의 경로 명령 구성을 같게 두어 d 트랜지션으로 이어지게(Safari 는 바로 바뀜)
 */
const SHACKLE = { closed: 'M8 10.5V7.5a4 4 0 0 1 8 0v3', open: 'M8 10.5V5.5a4 4 0 0 1 8 0v0.01' };
function LockIcon({ open }: { open: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5" />
      <path d={open ? SHACKLE.open : SHACKLE.closed} className={cx('[transition:d_.5s]', OPEN_EASE)} style={{ d: `path('${open ? SHACKLE.open : SHACKLE.closed}')` }} />
      <circle cx="12" cy="15.75" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** 상품 요금 카드 — 레퍼런스 pocket-hero 자리(아이콘·칩 → 자물쇠 → 펼치면 금액 칸·저장) */
function PriceCard({ p, d, k }: { p: Product; d: string; k: number }) {
  const router = useRouter();
  const { booting, prefs } = useApp();
  const [boot] = useState(booting); // 첫 진입 여부는 처음 값으로 고정
  const lockRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [wd, setWd] = useState(String(p.weekday));
  const [we, setWe] = useState(String(p.weekend));
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  // 저장 뒤 서버 값이 바뀌면 칸도 맞춤(렌더 중 이전 값과 비교)
  const [saved, setSaved] = useState(`${p.weekday}|${p.weekend}`);
  if (saved !== `${p.weekday}|${p.weekend}`) {
    setSaved(`${p.weekday}|${p.weekend}`);
    setWd(String(p.weekday));
    setWe(String(p.weekend));
  }
  const changed = Number(wd) !== p.weekday || Number(we) !== p.weekend;
  const valid = wd !== '' && we !== '';

  // 누르라는 힌트(문구 없이 움직임만): 잠겨 있는 동안 2초마다 둘레에 물결이 퍼지고 자물쇠를 열어 보려는 듯 흔든다.
  // 첫 번은 카드가 떠오른 뒤, 카드마다 조금씩 어긋나게. 펼치면 멈추고 다시 잠그면 이어서
  useEffect(() => {
    if (open || prefs.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const hint = () => {
      const btn = lockRef.current;
      const el = btn?.firstElementChild;
      if (!btn || !el) return;
      btn.animate(
        [
          { boxShadow: 'inset 0 0 0 1px var(--color-x-line), 0 0 0 0 color-mix(in srgb, var(--color-x-blue) 35%, transparent)' },
          { boxShadow: 'inset 0 0 0 1px var(--color-x-line), 0 0 0 14px color-mix(in srgb, var(--color-x-blue) 0%, transparent)' },
        ],
        { duration: 1500, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
      el.animate(
        [
          { transform: 'rotate(0deg)' },
          { transform: 'rotate(-14deg)', offset: 0.2 },
          { transform: 'rotate(11deg)', offset: 0.42 },
          { transform: 'rotate(-6deg)', offset: 0.64 },
          { transform: 'rotate(3deg)', offset: 0.82 },
          { transform: 'rotate(0deg)' },
        ],
        { duration: 1300, easing: 'ease-in-out' },
      );
    };
    let loop = 0;
    const first = window.setTimeout(() => {
      hint();
      loop = window.setInterval(hint, 2000);
    }, (boot ? 1900 : 1100) + k * 180);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(loop);
    };
  }, [open, boot, k, prefs.reduced]);

  function toggle() {
    if (open) {
      // 접으면 저장 안 한 값은 버린다
      setWd(String(p.weekday));
      setWe(String(p.weekend));
    }
    setMsg(null);
    setOpen(!open);
  }

  async function save() {
    const ok = await confirmDialog(`${p.name} 요금을 주중 ${won(Number(wd))} / 주말·공휴일·성수기 ${won(Number(we))}로 바꿀까요?\n이미 받은 예약 금액은 바뀌지 않습니다.`, { confirmLabel: '저장' });
    if (!ok) return;
    setMsg(null);
    start(async () => {
      const r = await updatePricesAction(p.type, Number(wd), Number(we));
      setMsg(r.ok ? { kind: 'ok', text: '저장했습니다. 새 예약부터 적용됩니다.' } : { kind: 'error', text: r.error ?? '저장하지 못했습니다.' });
      if (r.ok) setOpen(false);
      router.refresh();
    });
  }

  const field = (label: string, value: string, set: (v: string) => void, strong?: boolean) => (
    <label
      className={cx('grid gap-1 rounded-2xl px-3.5 py-3 [transition:background_.2s,box-shadow_.2s] focus-within:bg-white focus-within:shadow-[inset_0_0_0_1.5px_var(--color-x-blue)]', strong ? 'bg-x-blue-bg' : 'bg-x-soft')}
    >
      <span className="text-[12.5px] text-x-muted">{label}</span>
      <span className="flex items-baseline gap-0.5">
        <span className="text-[22px] font-medium text-x-muted">₩</span>
        <input
          value={value ? Number(value).toLocaleString('ko-KR') : ''}
          onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 8))}
          inputMode="numeric"
          aria-label={`${p.name} ${label}`}
          tabIndex={open ? undefined : -1}
          className="w-full min-w-0 bg-transparent text-[28px] leading-[1.15] font-medium tracking-[-0.03em] tabular-nums outline-none"
        />
      </span>
    </label>
  );

  return (
    <section className={cx(CARD, LIFT, 'flex flex-col gap-3')} style={css({ '--d': d })}>
      <header className={cx('flex items-center gap-3', RV)} style={css({ '--i': 0 })}>
        <span className="grid size-[42px] flex-none place-items-center rounded-[14px] bg-x-blue-bg text-x-blue">
          <Icon name={ICONS[p.type] ?? 'tag'} size={20} />
        </span>
        <h3 className={cx(H3, 'flex-1')}>{p.name}</h3>
        <span className={CHIP.base}>1동 1일</span>
      </header>
      <div className={cx('grid justify-items-center gap-2', RV)} style={css({ '--i': 1 })}>
        <button
          ref={lockRef}
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={id}
          aria-label={open ? `${p.name} 요금 잠그기` : `${p.name} 요금 잠금 풀기`}
          className={cx(CIRCLE.base, 'size-[52px]', open && CIRCLE.open)}
        >
          <span className="grid origin-[50%_70%] place-items-center">
            <LockIcon open={open} />
          </span>
        </button>
        {msg && !open ? (
          <p role={msg.kind === 'error' ? 'alert' : 'status'} className={cx('text-[12.5px]', msg.kind === 'error' ? 'text-x-red' : 'text-x-blue')}>
            {msg.text}
          </p>
        ) : null}
      </div>
      {/* 카드의 줄 간격(gap-3)은 펼침 안쪽(pt-3)으로 옮겨, 접혔을 때 자물쇠 아래가 비지 않게 */}
      <div id={id} className={cx('-mt-3 grid [transition:grid-template-rows_.9s]', OPEN_EASE, open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="-m-1 overflow-hidden p-1" inert={!open}>
          <div className="grid gap-3 pt-3">
            <div {...rowIn(open, 0)}>{field('주중', wd, setWd)}</div>
            <div {...rowIn(open, 1)}>{field('주말·공휴일·성수기', we, setWe, true)}</div>
            <div {...rowIn(open, 2)}>
              <div className="flex items-center gap-2">
                {msg && open ? (
                  <p role={msg.kind === 'error' ? 'alert' : 'status'} className={cx('flex-1 text-[12.5px]', msg.kind === 'error' ? 'text-x-red' : 'text-x-blue')}>
                    {msg.text}
                  </p>
                ) : (
                  <p className="flex-1 text-[12.5px] text-x-muted">{changed ? '바뀐 요금은 저장해야 적용됩니다' : '바꾼 요금은 새 예약부터'}</p>
                )}
                {changed && (
                  <button
                    type="button"
                    className={cx(BTN.xs, BTN.ghost)}
                    onClick={() => {
                      setWd(String(p.weekday));
                      setWe(String(p.weekend));
                    }}
                  >
                    되돌리기
                  </button>
                )}
                <button type="button" className={cx(BTN.sm, changed ? BTN.blue : BTN.soft)} disabled={pending || !changed || !valid} onClick={save}>
                  저장
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
