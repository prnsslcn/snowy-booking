'use client';

/*
  Dashboard v21 components/Charts.jsx 를 TSX 로 — 영역 차트(선이 그려지며 등장, 가리키면 십자선 + 말풍선),
  도넛(조각이 차례로 휘감기며 등장, 가리키면 그 조각만), 작은 추세선.
  레퍼런스의 세로 그라데이션 채움은 '불필요한 그라데이션 금지'(2026-12-01)에 따라 옅은 단색 채움으로.
*/

import { useId, useLayoutEffect, useRef, useState } from 'react';

import { css, cx } from '@/components/admin1/v21/util';

/** 점들을 부드러운 곡선 경로로(레퍼런스 smooth) */
function smooth(points: [number, number][], t = 0.18, floor = Infinity, ceil = -Infinity) {
  // 0 아래·최댓값(점유율 100%) 위로 출렁이지 않게 조절점을 바닥선·천장선 안으로
  const f = (v: number) => Math.max(ceil, Math.min(v, floor)).toFixed(1);
  if (points.length < 2) return points.length ? `M${points[0][0]} ${points[0][1]}` : '';
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let k = 0; k < points.length - 1; k++) {
    const [x0, y0] = points[k - 1] ?? points[k];
    const [x1, y1] = points[k];
    const [x2, y2] = points[k + 1];
    const [x3, y3] = points[k + 2] ?? points[k + 1];
    d += `C${(x1 + (x2 - x0) * t).toFixed(1)} ${f(y1 + (y2 - y0) * t)} ${(x2 - (x3 - x1) * t).toFixed(1)} ${f(y2 - (y3 - y1) * t)} ${x2} ${y2}`;
  }
  return d;
}

/** 눈금 최댓값을 보기 좋은 수로 */
function niceMax(v: number, steps = 4) {
  const raw = v / steps;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  return ([1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag) * steps;
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

export type Series = { id: string; label: string; values: number[]; color: string };

const PAD = { l: 52, r: 12, t: 16, b: 30 };

/** 여러 줄 영역 차트 — height 는 최소 높이(부모가 더 크면 채움) */
export function AreaChart({
  labels,
  tips,
  series,
  height: minHeight = 250,
  axis,
  format,
  max: fixedMax,
}: {
  labels: string[];
  /** 말풍선 제목(없으면 labels) */
  tips?: string[];
  series: Series[];
  height?: number;
  /** 세로 눈금 글자 */
  axis: (v: number) => string;
  /** 말풍선 값 글자(j = 줄 번호, k = 칸 번호) */
  format: (v: number, j: number, k: number) => string;
  /** 세로 눈금 최댓값 고정(점유율 100% 등). 없으면 값에 맞춰 */
  max?: number;
}) {
  const [ref, size] = useSize<HTMLDivElement>();
  const { width } = size;
  const height = Math.max(minHeight, size.height);
  const [hover, setHover] = useState<number | null>(null);

  const n = labels.length;
  const iw = Math.max(width - PAD.l - PAD.r, 10);
  const ih = height - PAD.t - PAD.b;
  const max = fixedMax ?? niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const x = (k: number) => PAD.l + (n === 1 ? iw / 2 : (k / (n - 1)) * iw);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const every = Math.ceil(n / Math.max(1, Math.floor(iw / 46)));

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = n === 1 ? 0 : Math.round(((e.clientX - r.left - PAD.l) / iw) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, k)));
  };
  const tipTop = hover === null || !series.length ? 0 : Math.min(...series.map((s) => y(s.values[hover])));

  return (
    <div ref={ref} className="relative mt-2.5 w-full flex-1" style={{ minHeight }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label={series.map((s) => s.label).join(', ')}
          className="absolute inset-0 block touch-pan-y overflow-visible"
        >
          {[0, 1, 2, 3, 4].map((t) => {
            const v = (max / 4) * t;
            return (
              <g key={t}>
                <line x1={PAD.l} x2={PAD.l + iw} y1={y(v)} y2={y(v)} className="stroke-x-line [stroke-dasharray:3_5]" />
                <text x={PAD.l - 10} y={y(v) + 4} textAnchor="end" className="fill-x-muted text-[11px]">
                  {t === 0 ? '0' : axis(v)}
                </text>
              </g>
            );
          })}

          {series.map((s, j) => {
            const line = smooth(s.values.map((v, k) => [x(k), y(v)]), 0.18, PAD.t + ih, fixedMax === undefined ? -Infinity : PAD.t);
            const area = n > 1 ? `${line}L${x(n - 1)} ${PAD.t + ih}L${x(0)} ${PAD.t + ih}Z` : '';
            return (
              <g key={s.id} style={css({ '--j': j })}>
                {area && (
                  <path
                    d={area}
                    fill={s.color}
                    fillOpacity={0.08}
                    className="[animation:x-fade-in_1.2s_var(--ease-x)_backwards] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+760ms+var(--j,0)*180ms)] settled:[animation-delay:calc(300ms+var(--j,0)*140ms)]"
                  />
                )}
                {n > 1 ? (
                  <path
                    d={line}
                    pathLength={1}
                    style={{ stroke: s.color }}
                    className="fill-none [stroke-dasharray:1] [stroke-linecap:round] [stroke-width:2.6] [animation:x-draw_1.6s_var(--ease-x)_backwards] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+420ms+var(--j,0)*180ms)] settled:[animation-delay:calc(var(--j,0)*140ms)]"
                  />
                ) : (
                  <circle cx={x(0)} cy={y(s.values[0] ?? 0)} r={5} style={{ fill: s.color }} />
                )}
              </g>
            );
          })}

          {labels.map((l, k) =>
            k % every === 0 || k === n - 1 ? (
              <text key={l + k} x={x(k)} y={height - 8} textAnchor="middle" className={cx('text-[11px]', hover === k ? 'fill-x-ink font-semibold' : 'fill-x-muted')}>
                {l}
              </text>
            ) : null,
          )}

          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} className="stroke-x-ink opacity-35 [stroke-dasharray:4_4]" />
              {series.map((s) => (
                <circle
                  key={s.id}
                  cx={x(hover)}
                  cy={y(s.values[hover])}
                  r="5.5"
                  style={{ stroke: s.color }}
                  className="origin-center fill-white [stroke-width:3] [transform-box:fill-box] [animation:x-pop-in_.3s_var(--ease-x-spring)_backwards]"
                />
              ))}
            </g>
          )}
        </svg>
      )}

      {hover !== null && series.length > 0 && (
        <div
          className={cx(
            'pointer-events-none absolute z-[5] grid min-w-[150px] gap-1 rounded-[14px] bg-x-solid px-3 py-2.5 text-xs text-white shadow-x-pop [transition:left_.18s_var(--ease-x),top_.18s_var(--ease-x)]',
            x(hover) > width - 150 ? '[transform:translate(calc(-100%+24px),calc(-100%-16px))]' : '[transform:translate(-50%,calc(-100%-16px))]',
          )}
          style={{ left: x(hover), top: tipTop }}
        >
          <strong className="text-[12.5px]">{(tips ?? labels)[hover]}</strong>
          {series.map((s, j) => (
            <span key={s.id} className="flex items-center gap-[7px] text-white/[.72]">
              <i className="size-2 flex-none rounded-full bg-[var(--c)] shadow-[0_0_0_1.5px_rgba(255,255,255,.6)]" style={css({ '--c': s.color })} />
              {s.label}
              <b className="ml-auto pl-3 font-semibold whitespace-nowrap text-white tabular-nums">{format(s.values[hover], j, hover)}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export type DonutItem = { name: string; value: number; color: string };

/** 도넛 — 조각이 차례로 휘감기며 등장. active 로 한 조각 강조 */
export function Donut({
  items,
  size = 186,
  stroke = 13,
  active,
  onActive,
  format,
  label,
}: {
  items: DonutItem[];
  size?: number;
  stroke?: number;
  active: string | null;
  onActive: (name: string | null) => void;
  format: (v: number) => string;
  label: string;
}) {
  const sum = items.reduce((a, b) => a + b.value, 0);
  const total = sum || 1;
  const r = 50 - stroke / 2 - 2;
  const focus = items.find((i) => i.name === active);
  // 조각마다 앞 조각이 끝난 자리(원 둘레 %)에서 시작
  const segs = items.map((it, k) => ({
    ...it,
    len: (it.value / total) * 100,
    start: items.slice(0, k).reduce((a, b) => a + (b.value / total) * 100, 0),
  }));

  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full overflow-visible [transform:rotate(-90deg)]">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth={stroke} className="stroke-x-soft" />
        {segs
          .filter((s) => s.len > 0)
          .map((s, j) => (
            <circle
              key={s.name}
              cx="50"
              cy="50"
              r={r}
              fill="none"
              pathLength={100}
              strokeWidth={focus?.name === s.name ? 17 : stroke}
              className={cx(
                'cursor-pointer [transition:stroke-width_.35s_var(--ease-x),opacity_.3s] [animation:x-seg-in_1.1s_var(--ease-x)_backwards] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+420ms+var(--j)*110ms)] settled:[animation-delay:calc(var(--j)*80ms)]',
                focus && focus.name !== s.name && 'opacity-[.28]',
              )}
              style={{ stroke: s.color, strokeDasharray: `${Math.max(s.len - 0.8, 0.1)} ${100 - s.len + 0.8}`, strokeDashoffset: -s.start, ...css({ '--j': j }) }}
              onPointerEnter={() => onActive(s.name)}
              onPointerLeave={() => onActive(null)}
            />
          ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center justify-items-center text-center">
        <span className="text-[12.5px] text-x-muted">{focus ? focus.name : label}</span>
        <strong key={focus?.name ?? 'total'} className="text-[21px] font-semibold tracking-[-0.03em] tabular-nums [animation:x-rise_.4s_var(--ease-x)_backwards]">
          {format(focus ? focus.value : sum)}
        </strong>
        {focus && <em className="text-xs font-semibold text-x-blue not-italic">{Math.round((focus.value / total) * 100)}%</em>}
      </div>
    </div>
  );
}

/** 작은 추세선 — 왼쪽부터 닦이듯 등장 */
export function Sparkline({ values, color = 'var(--color-x-blue)', height = 46 }: { values: number[]; color?: string; height?: number }) {
  const id = useId();
  const pts: [number, number][] = (values.length === 1 ? [values[0], values[0]] : values).map((v, k, arr) => {
    const min = Math.min(...arr);
    const span = Math.max(...arr) - min || 1;
    return [(k / Math.max(arr.length - 1, 1)) * 100, 4 + (1 - (v - min) / span) * 30];
  });
  const line = smooth(pts, 0.18, 34);
  return (
    <svg
      key={id}
      viewBox="0 0 100 36"
      preserveAspectRatio="none"
      style={{ height }}
      aria-hidden="true"
      className="block w-full overflow-visible [animation:x-wipe_1.3s_var(--ease-x)_backwards] [animation-delay:calc(var(--base,0ms)+var(--d,0ms)+450ms)] settled:[animation-delay:0ms]"
    >
      <path d={`${line}L100 36L0 36Z`} fill={color} fillOpacity={0.1} />
      <path d={line} style={{ stroke: color }} vectorEffect="non-scaling-stroke" className="fill-none [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2.2]" />
    </svg>
  );
}
