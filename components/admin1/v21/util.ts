import type { CSSProperties } from 'react';
import { twMerge } from 'tailwind-merge';

/**
 * 서버·클라이언트 공용 — 클래스 합치기. 같은 속성 클래스가 겹치면 뒤에 적은 것이 이긴다(tailwind-merge).
 * 레퍼런스 CSS 의 '.circle.sm' 처럼 기본 모양에 덧씌우는 방식을 그대로 쓰기 위해.
 */
export const cx = (...parts: (string | false | null | undefined)[]) => twMerge(parts.filter(Boolean).join(' '));
export const css = (v: Record<string, string | number>) => v as CSSProperties;
