'use client';

/*
  /admin1 현장 배정 — 기존 components/admin/SiteMap.tsx 의 동작을 그대로 옮기고 모양만 Dashboard v21 결로.
  - 예약의 유닛은 도착 전까지 가배정(재고 계산용)일 뿐이라 배치도에 그리지 않는다.
    배치도의 '찬 자리' = 입실·퇴실한 손님(+ 특수 S1·S2 는 등록한 자리).
  - 손님 도착 → 찾기(이름·전화 뒤 4자리·예약번호) → 고르면 앉을 수 있는 빈자리가 밝아짐 → 원하는 자리를 누르면 배정 + 입실.
    (그 자리를 아직 안 온 예약이 가배정으로 잡고 있으면 DB 가 맞바꾼다)
  - 입실한 손님을 고르고 '자리 옮기기' 뒤 다른 빈자리를 누르면 자리 이동.
  - 빈 S1·S2 를 누르면 특수 등록(예약 오류·지인 방문 등, 무상).
  등장: 칸이 레퍼런스 점 격자처럼 물결로 튀어나온다(dotIn).
*/

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';

import { StatusChip } from '@/components/admin1/v21/Bookings';
import { BTN, CARD, CARD_HEAD, CHIP, CIRCLE, H3, INPUT, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { useApp } from '@/components/admin1/v21/AppShell';
import { Avatar, css, cx, PageHead } from '@/components/admin1/v21/ui';
import { confirmDialog } from '@/components/ui/Dialog';
import { DatePicker } from '@/components/ui/DatePicker';
import { cancelSpecialAction, checkInAction, checkOutAction, registerSpecialAction, seatAction, undoCheckAction } from '@/lib/admin/actions';
import type { BoardBooking, BoardCell, BoardGroup } from '@/lib/admin/board';
import { MAP_BASE, MAP_BLOCKS, MAP_COLS, SLOT_ORDER, SPECIAL_NUDGE_PX, type MapRow, type MapSlot, type SlotType } from '@/lib/admin/site-map';
import { formatDateKorean, formatPhone } from '@/lib/format';

type Item = { booking: BoardBooking; cell: BoardCell; type: SlotType; typeName: string };
type Tile = { slot: MapSlot; cell: BoardCell; typeName: string };
type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => void;

/** "카바나 12호" → "12호", "카라반 A" → "A" (칸 안에서는 상품명 생략) */
function shortLabel(label: string) {
  const m = label.match(/(\d+\s*호|\b[A-Z])$/);
  return m ? m[1] : label;
}

/** 폰 자리 목록의 묶음 순서 */
const PHONE_GROUPS: { type: SlotType; label: string }[] = [
  { type: 'cabana', label: '카바나' },
  { type: 'caravan', label: '카라반' },
  { type: 'caravan_group', label: '단체카라반' },
  { type: 'special', label: '특수' },
];

const SEATED = new Set(['checked_in', 'checked_out']);
const ROW_LINE: Record<MapRow, { tile: number; tag: number }> = { top: { tile: 2, tag: 1 }, bottom: { tile: 4, tag: 5 } };

/** 칸에 찬 손님: 입실·퇴실한 손님, 특수 자리는 등록(확정)부터 */
function occupantOf(cell: BoardCell, type: SlotType): BoardBooking | null {
  const b = cell.booking;
  if (!b) return null;
  if (SEATED.has(b.status)) return b;
  if (type === 'special' && b.status === 'confirmed') return b;
  return null;
}

function seatName(cell: BoardCell, type: SlotType) {
  return type === 'special' ? cell.label : shortLabel(cell.label);
}

function tileText(cell: BoardCell, type: SlotType) {
  if (type === 'special') return cell.label;
  const n = shortLabel(cell.label).replace(/\s*호$/, '');
  return type === 'caravan_group' ? `G${n}` : n;
}

function matches(b: BoardBooking, q: string) {
  const n = q.replace(/\s/g, '');
  if (!n) return true;
  const d = n.replace(/\D/g, '');
  return b.guestName.replace(/\s/g, '').includes(n) || (d.length >= 2 && ((b.guestPhone ?? '').endsWith(d) || (b.lookupCode ?? '') === d));
}

/* 칸 모양 — 흰 카드 위 옅은 칸. 점선 대신 면, 입실은 남색 칸 + 옅은 그림자 */
const T = {
  checkedIn: 'bg-x-blue text-white shadow-[0_8px_16px_-10px_rgba(31,68,105,.9)]',
  checkedOut: 'bg-x-soft-2 text-x-ink-2/70',
  special: 'bg-white text-x-ink shadow-[inset_0_0_0_1.5px_var(--color-x-blue-soft)]',
  blackout:
    'text-x-faint [background-color:var(--color-x-soft)] [background-image:linear-gradient(135deg,rgba(14,26,43,.07)_25%,transparent_25%_50%,rgba(14,26,43,.07)_50%_75%,transparent_75%)] bg-[length:8px_8px]',
  empty: 'bg-x-panel text-x-muted enabled:hover:bg-x-soft-2 enabled:hover:text-x-ink',
  take: 'bg-x-blue-bg text-x-blue shadow-[inset_0_0_0_1.5px_var(--color-x-blue)] enabled:hover:bg-[#d6e4f2] enabled:hover:[transform:translateY(-2px)]',
  selected: 'z-10 bg-x-solid text-white [transform:scale(1.08)] shadow-[0_0_0_3px_var(--color-x-card),0_0_0_5px_var(--color-x-blue-2),0_12px_22px_-12px_rgba(14,26,43,.6)]',
};

function tileTone(occ: BoardBooking | null, cell: BoardCell) {
  if (occ?.status === 'checked_in') return T.checkedIn;
  if (occ?.status === 'checked_out') return T.checkedOut;
  if (occ) return T.special; // 특수 등록(입실 전)
  if (cell.blackout) return T.blackout;
  return T.empty;
}

/** 날짜 이동 — 이전 날 · 날짜 고르기 · 다음 날 · 오늘. 주소(?date=)에 남는다 */
function shift(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function DateNav1({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  const go = (d: string) => router.push(`/admin1/board?date=${d}`);
  return (
    <>
      <button type="button" onClick={() => go(shift(date, -1))} aria-label="이전 날" className={cx(CIRCLE.base, CIRCLE.sm)}>
        <Icon name="chevronLeft" size={17} />
      </button>
      <div className="w-[170px]">
        <DatePicker value={date} onChange={(v) => v && go(v)} aria-label="날짜" />
      </div>
      <button type="button" onClick={() => go(shift(date, 1))} aria-label="다음 날" className={cx(CIRCLE.base, CIRCLE.sm)}>
        <Icon name="chevronRight" size={17} />
      </button>
      {date !== today && (
        <button type="button" onClick={() => go(today)} className={cx(BTN.sm, BTN.outline)}>
          오늘
        </button>
      )}
    </>
  );
}

/** 칸 크기 — 3:4(폭 66 · 높이 88). 배치도는 카드보다 넓어 좌우로 밀어 봄 */
const TILE_W = 66;
const TILE_GAP = 6;

/** 부드럽게 가로 스크롤(감속 곡선). 손대면 멈춤 */
function glideTo(el: HTMLElement, left: number, ms = 750) {
  const from = el.scrollLeft;
  const to = Math.max(0, Math.min(left, el.scrollWidth - el.clientWidth));
  if (Math.abs(to - from) < 2) return () => {};
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced') {
    el.scrollLeft = to;
    return () => {};
  }
  let raf = 0;
  let t0: number | undefined;
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const step = (now: number) => {
    t0 ??= now;
    const t = Math.min(1, (now - t0) / ms);
    el.scrollLeft = from + (to - from) * ease(t);
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  const stop = () => cancelAnimationFrame(raf);
  el.addEventListener('pointerdown', stop, { once: true });
  el.addEventListener('wheel', stop, { once: true, passive: true });
  return stop;
}

/**
 * 넘겨 볼 수 있다는 힌트 — 배치도가 살짝(화면 1/6, 최대 160px) 밀렸다 돌아옴.
 * scrollLeft(정수 px 단위로 끊김) 대신 안쪽 판을 transform 으로 움직여 부드럽게, 꺾이는 곳·끝은 사인 곡선으로 속도 0. 손대면 멈춤
 */
function peekScroll(el: HTMLElement) {
  const inner = el.firstElementChild as HTMLElement | null;
  const dist = Math.min(el.clientWidth / 6, 160, el.scrollWidth - el.clientWidth);
  if (!inner || dist < 24 || el.scrollLeft > 0) return () => {};
  const sine = 'cubic-bezier(0.37, 0, 0.63, 1)';
  const anim = inner.animate(
    [
      { transform: 'translateX(0)', easing: sine },
      { transform: `translateX(${-dist}px)`, offset: 0.42, easing: sine },
      { transform: 'translateX(0)' },
    ],
    { duration: 1700 },
  );
  const stop = () => anim.cancel();
  el.addEventListener('pointerdown', stop, { once: true });
  el.addEventListener('wheel', stop, { once: true, passive: true });
  return stop;
}

export function Board1({ groups, date, today }: { groups: BoardGroup[]; date: string; today: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState('');
  const [selId, setSelIdRaw] = useState<string | null>(null);
  // 입실한 손님 자리 옮기기는 '자리 옮기기'를 눌렀을 때만(실수로 옮기지 않게)
  const [moving, setMoving] = useState(false);
  const setSelId = (id: string | null) => {
    setSelIdRaw(id);
    setMoving(false);
  };
  const [registerUnit, setRegisterUnit] = useState<Tile | null>(null);
  const [error, setError] = useState('');
  // 배치도 가로 스크롤 — 마우스로 끌어서도(터치는 브라우저 기본). 끌었으면 그 클릭은 무시
  const mapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; left: number } | null>(null);
  const draggedRef = useRef(false);
  const { booting } = useApp();
  const [boot] = useState(booting); // 첫 진입 여부는 처음 값으로 고정
  const touchedRef = useRef(false);
  // 들어오면 한 번 — 카드가 다 내려앉은 뒤 배치도를 1/3 쯤 밀었다 돌아옴(옆으로 넘겨 볼 수 있다는 힌트)
  useEffect(() => {
    let stop = () => {};
    const t = setTimeout(
      () => {
        const el = mapRef.current;
        if (!el || touchedRef.current || el.offsetParent === null) return; // 폰(배치도 숨김)·이미 손댄 경우 생략
        if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced') return;
        stop = peekScroll(el);
      },
      boot ? 2300 : 1500,
    );
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [boot]);
  const onMapDown = (e: React.PointerEvent<HTMLDivElement>) => {
    touchedRef.current = true;
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    draggedRef.current = false;
    dragRef.current = { x: e.clientX, left: e.currentTarget.scrollLeft };
  };
  const onMapMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = dragRef.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    if (!draggedRef.current && Math.abs(dx) < 5) return;
    draggedRef.current = true;
    e.currentTarget.scrollLeft = g.left - dx;
  };
  const onMapUp = () => {
    dragRef.current = null;
  };
  const onMapClickCapture = (e: React.MouseEvent) => {
    if (!draggedRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    draggedRef.current = false;
  };

  const { tiles, offMap, items } = useMemo(() => {
    const tiles: Tile[] = [];
    const offMap: BoardCell[] = [];
    const items: Item[] = [];
    for (const g of groups) {
      const type = g.type as SlotType;
      const order = SLOT_ORDER[type] ?? [];
      g.cells.forEach((cell, i) => {
        if (order[i]) tiles.push({ slot: order[i], cell, typeName: g.name });
        else offMap.push(cell);
        if (cell.booking) items.push({ booking: cell.booking, cell, type, typeName: g.name });
      });
    }
    return { tiles, offMap, items };
  }, [groups]);

  const searching = q.trim().length > 0;
  const hits = items.filter((x) => matches(x.booking, q));
  const selectedId = selId ?? (searching && hits.length === 1 ? hits[0].booking.id : null);
  const sel = items.find((x) => x.booking.id === selectedId) ?? null;

  // 고른 손님이 자리를 고르는 중인지(도착 배정 / 입실 손님 이동). 특수는 자리가 정해져 있어 제외.
  const seating =
    !!sel && sel.type !== 'special' && date <= today && (sel.booking.status === 'confirmed' || (sel.booking.status === 'checked_in' && moving));
  const canTake = (t: Tile) =>
    seating &&
    t.slot.type === sel!.type &&
    !t.cell.blackout &&
    !occupantOf(t.cell, t.slot.type) &&
    !(sel!.booking.status === 'checked_in' && t.cell.unitId === sel!.cell.unitId);

  const run: Run = (fn, after) => {
    setError('');
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? '처리하지 못했습니다.');
        router.refresh();
        return;
      }
      after?.();
      router.refresh();
    });
  };

  function afterCheckIn(bookingId: string) {
    setQ('');
    setSelId(bookingId);
  }

  async function onTile(t: Tile) {
    setError('');
    const occ = occupantOf(t.cell, t.slot.type);
    if (sel && canTake(t)) {
      const b = sel.booking;
      const where = `${t.typeName} ${seatName(t.cell, t.slot.type)}`;
      const ok = await confirmDialog(
        b.status === 'confirmed' ? `${b.guestName}님을 ${where}에 배정할까요?\n배정과 함께 입실 처리됩니다.` : `${b.guestName}님 자리를 ${where}(으)로 옮길까요?`,
        { confirmLabel: b.status === 'confirmed' ? '배정·입실' : '옮기기' },
      );
      // 입실(배정)하면 검색창을 비우고, 방금 앉힌 손님은 계속 보여 준다
      if (ok) run(() => seatAction(b.id, t.cell.unitId), () => (b.status === 'confirmed' ? afterCheckIn(b.id) : setMoving(false)));
      return;
    }
    if (occ) {
      setRegisterUnit(null);
      setSelId(occ.id === selectedId ? null : occ.id);
      return;
    }
    if (!seating && t.slot.type === 'special' && !t.cell.blackout && date >= today) {
      setSelId(null);
      setRegisterUnit(t);
    }
  }

  const waiting = items.filter((x) => x.booking.status === 'confirmed' && x.type !== 'special');
  const count = (s: string) => items.filter((x) => x.booking.status === s).length;
  const freeBy = (type: SlotType) => tiles.filter((t) => t.slot.type === type && !t.cell.blackout && !occupantOf(t.cell, type)).length;

  // 묶음(이름표) 안 빈자리 — 특수는 세지 않음
  const freeIn = (blk: (typeof MAP_BLOCKS)[number]) =>
    tiles.filter((t) => t.slot.row === blk.row && t.slot.col >= blk.from && t.slot.col <= blk.to && !t.cell.blackout && !occupantOf(t.cell, t.slot.type)).length;
  // 검색·선택에 걸린 칸(배정할 수 있는 자리 / 고른 손님 / 찾은 손님) — 그쪽으로 부드럽게 가로 스크롤
  const isTarget = (t: Tile) => {
    const occ = occupantOf(t.cell, t.slot.type);
    if (seating) return canTake(t) || (!!occ && occ.id === selectedId);
    if (occ && occ.id === selectedId) return true;
    return searching && !!occ && matches(occ, q);
  };
  const targetKey = tiles.filter(isTarget).map((t) => t.cell.unitId).join(',');
  useEffect(() => {
    const el = mapRef.current;
    if (!el || !targetKey) return;
    const hits = [...el.querySelectorAll<HTMLElement>('[data-target]')];
    if (!hits.length) return;
    const box = el.getBoundingClientRect();
    const lefts = hits.map((h) => h.getBoundingClientRect().left - box.left + el.scrollLeft);
    const rights = hits.map((h) => h.getBoundingClientRect().right - box.left + el.scrollLeft);
    const minL = Math.min(...lefts);
    const maxR = Math.max(...rights);
    // 다 들어가면 가운데로, 넓으면 첫 칸이 왼쪽 여백 뒤에 오게
    const left = maxR - minL <= el.clientWidth - 48 ? (minL + maxR) / 2 - el.clientWidth / 2 : minL - 24;
    return glideTo(el, left);
  }, [targetKey]);

  const STATS = [
    { label: '이용 전', value: waiting.length, sw: 'bg-x-blue-bg shadow-[inset_0_0_0_1.5px_var(--color-x-blue)]' },
    { label: '이용 중', value: count('checked_in'), sw: T.checkedIn },
    { label: '퇴실', value: count('checked_out'), sw: T.checkedOut },
    { label: '빈자리', value: freeBy('cabana') + freeBy('caravan') + freeBy('caravan_group'), sw: T.empty },
  ];

  const rank: Record<string, number> = { confirmed: 0, pending_payment: 1, cancel_requested: 2, checked_in: 3, checked_out: 4 };
  const list = (searching ? hits : items)
    .slice()
    .sort((a, b) => (rank[a.booking.status] ?? 9) - (rank[b.booking.status] ?? 9) || a.typeName.localeCompare(b.typeName));

  return (
    <>
      <PageHead title="현장 배정" crumbs={[{ label: '개요', href: '/admin1' }, { label: `${formatDateKorean(date)}${date === today ? ' · 오늘' : ''}` }]}>
        <DateNav1 date={date} today={today} />
      </PageHead>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {/* 배치도 — 태블릿·PC. 폰에서는 아래 '자리 목록'으로 */}
        <section className={cx(CARD, 'flex flex-col gap-3')} style={css({ '--d': '0ms' })}>
          <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
            <h3 className={H3}>배치도</h3>
          </header>

          {/* 오늘 숫자 — 색 점은 배치도 칸 색과 같음 */}
          <ul className={cx('grid grid-cols-4 gap-2', RV)} style={css({ '--i': 1 })}>
            {STATS.map((x) => (
              <li key={x.label} className="grid gap-1 rounded-2xl bg-x-panel px-3.5 py-2.5 max-[720px]:px-2.5">
                <span className="flex items-center gap-1.5 text-[12.5px] whitespace-nowrap text-x-muted max-[720px]:text-[12px]">
                  <i className={cx('size-2.5 flex-none rounded-[4px] max-[720px]:hidden', x.sw)} />
                  {x.label}
                </span>
                <strong className="text-[24px] leading-none font-medium tracking-[-0.03em] tabular-nums max-[720px]:text-[20px]">{x.value}</strong>
              </li>
            ))}
          </ul>

          {/* 배치도 — 칸 3:4(66×88), 카드보다 넓게 펼쳐 좌우로 밀어 봄(터치 쓸기·마우스 끌기·가로 휠). 카드 끝까지 밀리게 좌우 여백까지 */}
          <div
            ref={mapRef}
            onPointerDown={onMapDown}
            onPointerMove={onMapMove}
            onPointerUp={onMapUp}
            onPointerLeave={onMapUp}
            onClickCapture={onMapClickCapture}
            className="-mx-[18px] hidden cursor-grab overflow-x-auto overscroll-x-contain px-[18px] pt-1 pb-2 select-none [scrollbar-width:none] active:cursor-grabbing md:block [&::-webkit-scrollbar]:hidden"
          >
            <div
              className="grid w-max"
              style={{ gridTemplateColumns: `repeat(${MAP_COLS}, ${TILE_W}px)`, columnGap: TILE_GAP, gridTemplateRows: 'auto auto 64px auto auto' }}
            >
              {/* 가운데 길 */}
              <div
                className={cx(
'h-8 self-center rounded-full bg-x-soft-2/70',
                  RV,
                )}
                style={css({ gridColumn: `1 / span ${MAP_COLS}`, gridRow: 3, '--i': 1 })}
                aria-hidden
              />

              {/* 묶음 이름표 */}
              {MAP_BLOCKS.map((b) => (
                <p
                  key={`${b.row}-${b.from}`}
                  className={cx('flex items-center gap-1.5 text-xs whitespace-nowrap', b.row === 'top' ? 'pb-2.5' : 'pt-2.5', RV)}
                  style={css({ gridColumn: `${b.from} / ${b.to + 1}`, gridRow: ROW_LINE[b.row].tag, translate: b.label === '특수' ? `${SPECIAL_NUDGE_PX}px 0` : '0 0', '--i': 1 })}
                >
                  <span className="h-px flex-1 bg-x-soft-2" />
                  <span className="font-semibold text-x-ink-2">{b.label}</span>
                  {b.label !== '특수' && <span className="text-x-faint tabular-nums">빈 {freeIn(b)}</span>}
                  <span className="h-px flex-1 bg-x-soft-2" />
                </p>
              ))}

              {/* 푸드트레일러 */}
              <div
                className="flex items-center justify-center rounded-[14px] bg-x-solid px-1 text-center text-[13px] leading-tight font-semibold text-white shadow-[0_8px_16px_-10px_rgba(14,26,43,.8)] animate-x-dot-in [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+380ms)]"
                style={{ gridColumn: `${MAP_BASE.col} / span ${MAP_BASE.span}`, gridRow: ROW_LINE[MAP_BASE.row].tile }}
              >
                {MAP_BASE.label}
              </div>

              {/* 칸 — 레퍼런스 점 격자처럼 왼쪽 위부터 물결로 튀어나옴 */}
              {tiles.map((t) => {
                const occ = occupantOf(t.cell, t.slot.type);
                const take = canTake(t);
                const isSel = !!occ && occ.id === selectedId;
                const isReg = registerUnit?.cell.unitId === t.cell.unitId;
                const dim = (seating && !take && !isSel) || (searching && !seating && !(occ && matches(occ, q)));
                const clickable = take || !!occ || (!seating && t.slot.type === 'special' && !t.cell.blackout && date >= today);
                const wave = t.slot.col + (t.slot.row === 'top' ? 0 : 3);
                return (
                  <button
                    key={t.cell.unitId}
                    data-target={isTarget(t) || undefined}
                    type="button"
                    disabled={pending || !clickable}
                    onClick={() => onTile(t)}
                    title={`${t.typeName} ${seatName(t.cell, t.slot.type)}${occ ? ` · ${occ.guestName}` : t.cell.blackout ? ' · 점검' : ' · 빈자리'}`}
                    aria-label={`${t.cell.label}${occ ? ` ${occ.guestName}` : t.cell.blackout ? ' 점검' : ' 빈자리'}`}
                    aria-pressed={isSel || isReg}
                    className={cx(
                      'relative flex aspect-[3/4] w-full flex-col items-center justify-center gap-1.5 rounded-[14px] px-1 text-[15px] font-semibold tracking-[-0.03em] tabular-nums',
                      '[transition:opacity_.25s,transform_.35s_var(--ease-x-spring),box-shadow_.25s,background-color_.25s,color_.2s] enabled:active:[transform:scale(.95)]',
                      'animate-x-dot-in [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+380ms+var(--w)*28ms)] settled:[animation-delay:calc(var(--w)*14ms)]',
                      take ? T.take : isSel || isReg ? T.selected : tileTone(occ, t.cell),
                      // 배정할 수 있게 된 자리는 차례로 살짝 튀어 오름
                      take && '[animation:x-take-in_.55s_var(--ease-x-spring)_both] [animation-delay:calc(var(--w)*18ms)]',
                      dim && 'opacity-30',
                    )}
                    style={css({ gridColumn: t.slot.col, gridRow: ROW_LINE[t.slot.row].tile, translate: t.slot.type === 'special' ? `${SPECIAL_NUDGE_PX}px 0` : '0 0', '--w': wave })}
                  >
                    <span>{tileText(t.cell, t.slot.type)}</span>
                    {occ && <span className="max-w-full truncate text-[11.5px] leading-none font-medium opacity-80">{occ.guestName.slice(0, 3)}</span>}
                    {isSel && occ && (
                      <span
                        className={cx(
                          'pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full bg-x-solid px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-white shadow-x-pop',
                          t.slot.row === 'top' ? 'top-full mt-2.5' : 'bottom-full mb-2.5',
                        )}
                      >
                        {occ.guestName}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 범례 */}
          <ul className={cx('hidden flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-x-muted md:flex', RV)} style={css({ '--i': 2 })}>
            {[
              [T.empty, '빈자리'],
              [T.checkedIn, '이용 중'],
              [T.checkedOut, '퇴실'],
              [T.special, '특수 등록'],
              [T.take, '배정할 수 있는 자리'],
              [T.blackout, '점검'],
            ].map(([cls, l]) => (
              <li key={l} className="flex items-center gap-1.5">
                <span className={cx('h-3 w-4 rounded-[4px]', cls)} />
                {l}
              </li>
            ))}
          </ul>
        </section>

        {offMap.length > 0 && <p className="px-1 text-[13px] text-x-ink-2">배치도에 자리가 없는 유닛: {offMap.map((c) => c.label).join(', ')}</p>}

        {/* 예약 찾기 + 예약 목록 — 한 카드, 가로선으로 나눔 */}
        <section className={cx(CARD, 'pt-3.5')} style={css({ '--d': '90ms' })}>
          <div className="grid gap-2">
          <label className={cx('relative', RV)} style={css({ '--i': 0 })}>
            <Icon name="search" size={19} className="pointer-events-none absolute top-1/2 left-[18px] -translate-y-1/2 text-x-muted" />
            <input
              value={q}
              onChange={(e) => {
                touchedRef.current = true;
                setQ(e.target.value);
                setSelId(null);
                setRegisterUnit(null);
              }}
              placeholder="이름 · 전화 뒤 4자리 · 예약번호"
              aria-label="예약 찾기"
              aria-describedby="board-hint"
              type="search"
              className={cx(INPUT, 'h-[52px] rounded-full bg-x-panel pl-[48px] text-[16px] focus:bg-x-card')}
            />
          </label>
          <p id="board-hint" className={cx('px-[18px] text-[12.5px]', searching && hits.length === 0 ? 'font-medium text-x-red' : 'text-x-muted', RV)} style={css({ '--i': 1 })}>
            {searching && hits.length === 0 ? '찾는 예약이 없습니다.' : '도착한 손님을 찾아 고른 뒤 원하는 빈자리를 누르면 배정·입실됩니다. 빈 S1·S2 를 누르면 특수 등록.'}
          </p>
          </div>
          <div className="mt-3 empty:hidden">
          {/* 고른 예약 / 특수 등록 — 검색과 목록 사이(2026-12-02) */}
          {registerUnit ? (
            <SpecialForm key={registerUnit.cell.unitId} tile={registerUnit} date={date} onDone={() => setRegisterUnit(null)} />
          ) : sel ? (
            <Selected
              key={sel.booking.id}
              item={sel}
              date={date}
              today={today}
              moving={moving}
              setMoving={setMoving}
              onCheckedIn={() => afterCheckIn(sel.booking.id)}
              free={freeBy(sel.type)}
              pending={pending}
              run={run}
              onClose={() => {
                // 검색 결과가 1건이면 그 손님이 자동으로 골라지므로, 닫을 때 검색도 비워야 꺼진다
                setQ('');
                setSelId(null);
              }}
            />
          ) : null}
          </div>
          <header className={cx(CARD_HEAD, 'mt-4 border-t border-x-line pt-4', RV)} style={css({ '--i': 2 })}>
            <h3 className={H3}>{searching ? `찾은 예약 ${list.length}` : `${date === today ? '오늘' : '이날'} 예약 ${list.length}`}</h3>
          </header>
          {list.length === 0 ? (
            <p className={cx('pt-3 pb-2 text-sm text-x-muted', RV)} style={css({ '--i': 1 })}>
              예약이 없습니다.
            </p>
          ) : (
            <>
              <div
                className={cx(
                  'mt-3 hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_96px_90px_110px] gap-x-4 px-3 pb-1.5 text-[11.5px] font-medium tracking-[0.05em] text-x-muted md:grid',
                  RV,
                )}
                style={css({ '--i': 1 })}
              >
                <span>성명</span>
                <span>예약 상품·자리</span>
                <span>휴대폰 뒷번호</span>
                <span>예약 번호</span>
                <span />
              </div>
              <ul className="mt-1">
                {list.map((x, k) => {
                  const b = x.booking;
                  const isSel = b.id === selectedId;
                  // 자리는 입실(특수는 등록) 뒤에만 보여 준다 — 그 전 유닛은 가배정이라 의미 없음
                  const seat = occupantOf(x.cell, x.type) ? seatName(x.cell, x.type) : '';
                  return (
                    <li key={b.id} className={RV} style={css({ '--i': Math.min(k, 8) + 2 })}>
                      <button
                        type="button"
                        onClick={() => {
                          setRegisterUnit(null);
                          setSelId(isSel ? null : b.id);
                        }}
                        className={cx(
                          'grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 rounded-2xl px-3 py-[11px] text-left [transition:background_.2s] md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_96px_90px_110px]',
                          isSel ? 'bg-x-soft' : 'hover:bg-x-soft',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <Avatar name={b.guestName} size={34} />
                          <span className="truncate text-sm font-medium">{b.guestName}</span>
                        </span>
                        <span className="text-[13.5px] font-medium text-x-blue">
                          {x.typeName}
                          {seat && ` ${seat}`}
                        </span>
                        <span className="text-[13.5px] text-x-ink-2 tabular-nums">{b.guestPhone ? `…${b.guestPhone.slice(-4)}` : ''}</span>
                        <span className="hidden text-[13.5px] text-x-ink-2 tabular-nums md:block">{b.lookupCode ? `#${b.lookupCode}` : ''}</span>
                        <span className="justify-self-end">
                          {x.type === 'special' && b.status === 'confirmed' ? <span className={CHIP.blue}>특수 등록</span> : <StatusChip b={{ status: b.status, cancelError: null, refundMethod: null }} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        {error && (
          <p role="alert" className="rounded-2xl bg-x-red-bg px-4 py-3 text-[13px] text-x-red">
            {error}
          </p>
        )}


        {/* 폰: 배치도 칸을 상품별 목록으로(같은 동작). 자리를 고르는 중이면 앉을 수 있는 자리만 */}
        <div className="grid gap-3 md:hidden">
          {PHONE_GROUPS.map((g) => {
            const rows = tiles
              .filter((t) => t.slot.type === g.type)
              .sort((a, b) => a.cell.label.localeCompare(b.cell.label, 'ko', { numeric: true }))
              .filter((t) => !seating || canTake(t));
            if (rows.length === 0) return null;
            return (
              <section key={g.type} className={cx(CARD, 'overflow-hidden p-0')} style={css({ '--d': '120ms' })}>
                <p className="flex items-baseline justify-between px-4 pt-3.5 pb-2 text-[13px] font-semibold">
                  {g.label}
                  <span className="text-xs font-normal text-x-muted">빈자리 {freeBy(g.type)}</span>
                </p>
                <ul className="divide-y divide-x-line">
                  {rows.map((t) => {
                    const occ = occupantOf(t.cell, t.slot.type);
                    const take = canTake(t);
                    const isSel = !!occ && occ.id === selectedId;
                    const clickable = take || !!occ || (!seating && t.slot.type === 'special' && !t.cell.blackout && date >= today);
                    return (
                      <li key={t.cell.unitId}>
                        <button
                          type="button"
                          disabled={pending || !clickable}
                          onClick={() => onTile(t)}
                          className={cx('flex min-h-[52px] w-full items-center gap-3 px-4 py-2 text-left', (isSel || take) && 'bg-x-soft')}
                        >
                          <span
                            className={cx(
                              'flex h-9 w-11 flex-none items-center justify-center rounded-[12px] text-[13px] font-semibold tabular-nums',
                              take ? T.take : isSel ? 'bg-x-solid text-white' : tileTone(occ, t.cell),
                            )}
                          >
                            {tileText(t.cell, t.slot.type)}
                          </span>
                          <span className={cx('min-w-0 flex-1 truncate text-[15px]', occ ? 'font-semibold' : 'text-x-muted')}>
                            {occ ? occ.guestName : t.cell.blackout ? '점검' : take ? '이 자리에 배정' : '빈자리'}
                          </span>
                          {occ && (
                            <span className="flex-none text-xs text-x-ink-2">{occ.status === 'checked_in' ? '이용 중' : occ.status === 'checked_out' ? '퇴실' : '특수 등록'}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>

      </div>
    </>
  );
}

/** 고른 예약 — 레퍼런스 검정 카드 결 */
function Selected({
  item,
  date,
  today,
  moving,
  setMoving,
  onCheckedIn,
  free,
  pending,
  run,
  onClose,
}: {
  item: Item;
  date: string;
  today: string;
  moving: boolean;
  setMoving: (v: boolean) => void;
  onCheckedIn: () => void;
  free: number;
  pending: boolean;
  run: Run;
  onClose: () => void;
}) {
  const b = item.booking;
  const special = item.type === 'special';
  const hasSeat = !!occupantOf(item.cell, item.type);

  let hint = '';
  if (b.status === 'confirmed' && !special) {
    hint =
      date > today
        ? '이용일 당일부터 자리 배정·입실을 할 수 있습니다.'
        : free > 0
          ? `밝게 표시된 빈자리(${free}) 중 원하는 자리를 누르면 배정과 함께 입실됩니다.`
          : '빈자리가 없습니다.';
  } else if (b.status === 'checked_in' && !special && moving) {
    hint = free > 0 ? '옮길 빈자리를 누르세요.' : '옮길 빈자리가 없습니다.';
  } else if (b.status === 'pending_payment') {
    hint = '결제 대기 중인 예약입니다.';
  } else if (b.status === 'cancel_requested') {
    hint = '환불 처리 중인 예약입니다.';
  }

  const onDark = cx(BTN.sm, 'bg-white/[.14] text-white hover:bg-white/[.24]');
  const onDarkMain = cx(BTN.sm, 'bg-white text-x-ink hover:bg-x-soft');

  return (
    <section className={cx(CARD, 'bg-x-solid px-5 py-5 text-white')} style={css({ '--d': '0ms' })}>
      <div className={cx('flex flex-wrap items-center gap-x-8 gap-y-4', RV)} style={css({ '--i': 0 })}>
        <div className="min-w-[72px]">
          <p className="text-[13px] font-medium text-white/60">{item.typeName}</p>
          <p className="mt-0.5 text-[34px] leading-none font-medium tracking-[-0.035em] tabular-nums">{hasSeat ? seatName(item.cell, item.type) : '—'}</p>
        </div>
        <div className="min-w-0 flex-1 basis-[200px]">
          <div className="flex items-center gap-2">
            <p className="truncate text-xl font-semibold tracking-[-0.02em]">{b.guestName}</p>
            {special && b.status === 'confirmed' ? <span className={CHIP.blue}>특수 등록</span> : <StatusChip b={{ status: b.status, cancelError: null, refundMethod: null }} />}
          </div>
          <p className="mt-1 text-sm text-white/70 tabular-nums">
            {b.guestPhone ? formatPhone(b.guestPhone) : '전화 없음'}
            {b.lookupCode ? ` · 예약번호 ${b.lookupCode}` : ''}
            {b.note ? ` · ${b.note}` : ''}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 md:w-auto">
          {special && b.status === 'confirmed' && date <= today && (
            <button type="button" className={onDarkMain} disabled={pending} onClick={() => run(() => checkInAction(b.id), onCheckedIn)}>
              입실 처리
            </button>
          )}
          {b.status === 'checked_in' && (
            <button type="button" className={onDarkMain} disabled={pending} onClick={() => run(() => checkOutAction(b.id))}>
              퇴실 처리
            </button>
          )}
          {b.status === 'checked_in' && !special && date <= today && (
            <button type="button" disabled={pending} onClick={() => setMoving(!moving)} className={cx(onDark, moving && 'bg-white/[.28]')} aria-pressed={moving}>
              {moving ? '옮기기 취소' : '자리 옮기기'}
            </button>
          )}
          {SEATED.has(b.status) && (
            <button type="button" disabled={pending} onClick={() => run(() => undoCheckAction(b.id))} className={onDark}>
              {b.status === 'checked_out' ? '퇴실 되돌리기' : '입실 되돌리기'}
            </button>
          )}
          {special ? (
            <button
              type="button"
              disabled={pending}
              onClick={async () => {
                if (await confirmDialog(`${item.cell.label} 특수 등록을 취소할까요?\n${b.guestName}`, { confirmLabel: '등록 취소', danger: true })) {
                  run(() => cancelSpecialAction(b.id), onClose);
                }
              }}
              className={onDark}
            >
              등록 취소
            </button>
          ) : (
            <Link href={`/admin1/bookings/${b.id}`} className={onDark}>
              예약 상세
            </Link>
          )}
          <button type="button" onClick={onClose} className={cx(CIRCLE.base, CIRCLE.sm, 'bg-white/[.14] text-white shadow-none hover:bg-white/[.24]')} aria-label="닫기">
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>
      {hint && (
        <p className={cx('mt-4 border-t border-white/10 pt-3.5 text-[13px] text-white/75', RV)} style={css({ '--i': 1 })}>
          {hint}
        </p>
      )}
    </section>
  );
}

/** 특수 S1·S2 등록 */
function SpecialForm({ tile, date, onDone }: { tile: Tile; date: string; onDone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const field = cx(INPUT, 'h-[42px] text-sm');

  return (
    <form
      className={CARD}
      style={css({ '--d': '0ms' })}
      onSubmit={(e) => {
        e.preventDefault();
        setError('');
        start(async () => {
          const res = await registerSpecialAction({ unitId: tile.cell.unitId, date, name, phone, note });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          router.refresh();
          onDone();
        });
      }}
    >
      <div className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <h3 className={H3}>{tile.cell.label} 특수 등록</h3>
        <p className="text-[13px] text-x-muted">예약 오류·지인 방문 등 · 무상(0원)</p>
      </div>
      <div className={cx('mt-4 grid gap-3 md:grid-cols-[1fr_1fr_1.4fr]', RV)} style={css({ '--i': 1 })}>
        <label className="grid gap-[7px]">
          <span className="text-[12.5px] font-medium text-x-muted">이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required className={field} />
        </label>
        <label className="grid gap-[7px]">
          <span className="text-[12.5px] font-medium text-x-muted">휴대폰(선택)</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className={cx(field, 'tabular-nums')} />
        </label>
        <label className="grid gap-[7px]">
          <span className="text-[12.5px] font-medium text-x-muted">메모(선택)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="사유 등" className={field} />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[13px] text-x-red">
          {error}
        </p>
      )}
      <div className={cx('mt-4 flex gap-2', RV)} style={css({ '--i': 2 })}>
        <button type="submit" className={cx(BTN.sm, BTN.blue, 'disabled:cursor-not-allowed disabled:opacity-45')} disabled={pending || !name.trim()}>
          등록
        </button>
        <button type="button" onClick={onDone} className={cx(BTN.sm, BTN.soft)}>
          닫기
        </button>
      </div>
    </form>
  );
}
