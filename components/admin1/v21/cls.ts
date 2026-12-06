/*
  Dashboard v21 공용 모양 — 레퍼런스 base.css · shell.css · dashboard.css 의 공용 클래스를 Tailwind 클래스 묶음으로 옮김.
  이름은 레퍼런스 클래스와 같게(CARD = .card, RV = .rv …). 지연 시간 변수도 같다:
    --base = 첫 진입 지연(560ms) · --d = 카드 순서 · --i = 카드 안 순서 · --k/--w = 줄·칸 순서
  'settled'(본문이 다 내려앉은 뒤)에는 새로 생기는 것만 빠르게 — settled: 변형.
  transform 은 레퍼런스처럼 transform 속성으로 쓴다(Tailwind translate-* 는 다른 속성이라 전환이 달라짐).
*/

import { cx } from '@/components/admin1/v21/util';

export { cx };

/* ── 카드 · 차례로 떠오르기 ── */
export const CARD =
  'relative rounded-x-lg bg-x-card px-[18px] py-4 animate-x-card-in [animation-delay:calc(var(--base,0ms)+var(--d,0ms))] settled:[animation-delay:0ms] [transition:transform_.4s_var(--ease-x),box-shadow_.4s_var(--ease-x)] compact:p-[18px]';
export const LIFT = 'hover:[transform:translateY(-3px)] hover:shadow-x-lift';
export const RV =
  'animate-x-rise [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+260ms+var(--i,0)*75ms)] settled:[animation-delay:calc(var(--i,0)*25ms)]';

export const CARD_HEAD = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5';
export const H3 = 'text-[19px] font-medium tracking-[-0.015em]';
export const CARD_ACTIONS = 'flex flex-wrap items-center gap-2';
export const BIG = 'text-[36px] font-medium tracking-[-0.035em] leading-[1.1] whitespace-nowrap tabular-nums compact:text-[30px]';
export const MUTED = 'text-x-muted';

/* ── 알약 버튼 ── */
const BTN_BASE =
  'relative inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap text-x-ink bg-x-card [transition:transform_.25s_var(--ease-x),background-color_.25s,color_.25s,box-shadow_.25s] hover:bg-x-soft active:[transform:scale(.96)]';
export const BTN = {
  base: `${BTN_BASE} h-[46px] px-5 text-[15px]`,
  sm: `${BTN_BASE} h-[38px] px-[15px] text-[13.5px]`,
  xs: `${BTN_BASE} h-[30px] px-3 text-[12.5px]`,
  outline: 'shadow-[inset_0_0_0_1px_var(--color-x-line)]',
  soft: 'bg-x-soft hover:bg-x-soft-2',
  solid: 'text-white bg-x-solid hover:bg-[#1b2a3e] hover:shadow-[0_10px_22px_-10px_rgba(0,0,0,.5)] hover:[transform:translateY(-1px)]',
  blue: 'overflow-hidden text-white bg-x-blue hover:bg-[#18385a] hover:shadow-[0_12px_24px_-12px_color-mix(in_srgb,var(--color-x-blue)_90%,transparent)] hover:[transform:translateY(-1px)]',
  /** (그라데이션 빛 줄기는 쓰지 않음 — 2026-12-01) */
  shine: '',
  danger: 'text-x-red bg-x-red-bg',
  ghost: 'bg-transparent hover:bg-x-soft',
  /* 드롭다운 안의 버튼 · 열림 */
  inDrop: 'bg-x-card',
  open: 'shadow-[inset_0_0_0_1.5px_var(--color-x-ink)]',
};

/* ── 둥근 아이콘 버튼 ── */
const CIRCLE_BASE =
  'relative inline-grid place-items-center flex-none rounded-full [transition:transform_.35s_var(--ease-x-spring),background-color_.25s,color_.25s,box-shadow_.25s] active:[transform:scale(.9)]';
export const CIRCLE = {
  base: `${CIRCLE_BASE} size-[46px] text-x-ink bg-x-card shadow-[inset_0_0_0_1px_var(--color-x-line)] hover:bg-x-soft`,
  sm: 'size-[38px]',
  xs: 'size-[30px]',
  soft: 'bg-x-soft shadow-none',
  solid: 'text-white bg-x-solid shadow-none',
  blue: 'text-white bg-x-blue shadow-none hover:bg-x-blue',
  white: 'text-x-ink bg-white shadow-none',
  /* ↗ 가 마우스를 올리면 45° 돈다 */
  go: '[&_svg]:[transition:transform_.45s_var(--ease-x-spring)] hover:[&_svg]:[transform:rotate(45deg)]',
  open: 'text-white bg-x-solid hover:bg-x-solid',
};

/* ── 작은 표시 ── */
export const BADGE =
  'absolute -top-0.5 -right-0.5 grid place-items-center min-w-[18px] h-[18px] px-[5px] rounded-full text-[10.5px] font-semibold text-white bg-x-blue shadow-[0_0_0_2px_var(--color-x-frame)] [animation:x-pop-in_.5s_var(--ease-x-spring)_1s_backwards]';
const CHIP_BASE = 'inline-flex items-center gap-[5px] h-[26px] px-2.5 rounded-full text-xs font-medium whitespace-nowrap';
export const CHIP = {
  base: `${CHIP_BASE} text-x-ink-2 bg-x-soft`,
  green: `${CHIP_BASE} text-[#0d7a3c] bg-x-green-bg`,
  red: `${CHIP_BASE} text-[#b42328] bg-x-red-bg`,
  amber: `${CHIP_BASE} text-[#8a6100] bg-x-amber-bg`,
  blue: `${CHIP_BASE} text-x-blue bg-x-blue-bg`,
  solid: `${CHIP_BASE} text-white bg-x-solid`,
  violet: `${CHIP_BASE} text-[#5a3fb4] bg-[#ece7fb]`,
};
/** 범례 점 — 색은 style --c */
export const DOT = 'inline-block size-[9px] flex-none rounded-full bg-[var(--c,var(--color-x-ink))]';

/* ── 입력 ── */
export const INPUT =
  'w-full h-[46px] px-4 border border-x-line rounded-[14px] text-[14.5px] bg-x-card outline-none [transition:border-color_.2s,box-shadow_.2s] focus:border-x-blue focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-x-blue)_14%,transparent)]';

/* ── 말풍선(data-tip) ── */
export const TIP =
  "relative after:content-[attr(data-tip)] after:absolute after:left-1/2 after:bottom-[calc(100%+8px)] after:z-40 after:px-2.5 after:py-1.5 after:rounded-[9px] after:text-[11.5px] after:font-medium after:leading-[1.2] after:text-white after:whitespace-nowrap after:bg-x-solid after:pointer-events-none after:opacity-0 after:[transform:translate(-50%,4px)_scale(.92)] after:[transition:opacity_.18s,transform_.3s_var(--ease-x-spring)] hover:after:opacity-100 hover:after:[transform:translate(-50%,0)_scale(1)] focus-visible:after:opacity-100";

/* ── 팝오버 · 메뉴 ── */
export const POP = 'absolute top-[calc(100%+10px)] z-[60] min-w-[230px] p-2 rounded-[20px] bg-x-card shadow-x-pop animate-x-pop-open';
export const POP_ALIGN = { right: 'right-0 origin-top-right', left: 'left-0 origin-top-left' };
export const POP_UP = 'top-auto bottom-[calc(100%+10px)] origin-bottom-right';
export const POP_H4 = 'text-sm font-semibold';
export const MENU_LI = '[animation:x-rise_.35s_var(--ease-x)_backwards] [animation-delay:calc(var(--i,0)*30ms)]';
export const MENU_ITEM =
  'flex items-center gap-[11px] w-full px-3 py-2.5 rounded-[13px] text-sm text-left [transition:background_.15s] hover:bg-x-soft [&>span]:flex-1';
