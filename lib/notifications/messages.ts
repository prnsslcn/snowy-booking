/**
 * 문자 문구 (순수 함수). 유닛 번호는 현장 배정이라 고객 문자에 넣지 않는다.
 *
 * (2026-11-29 운영자 결정) 비용 때문에 **단문(SMS, 90바이트 이하)** 으로 보낸다 — 한글 2바이트·숫자/영문 1바이트(EUC-KR).
 * 솔라피는 90바이트를 넘으면 자동으로 장문(LMS)으로 보내므로, 줄을 늘리면 비용이 오른다.
 * 가장 긴 경우(단체카라반·12/31(금)·환불 210,000원)로 확정 84바이트, 취소 73바이트.
 * 문의 전화는 넣지 않는다(발신번호가 곧 문의 번호). 이용 시간·규정·입장권 안내는 사이트에 있다.
 */

import { SMS_BRAND, siteUrl } from '@/lib/site-config';

export interface BookingInfo {
  lookupCode: string | null;
  guestName: string;
  guestPhone: string | null;
  /** 온라인 예약은 인원을 받지 않아 null */
  guestCount: number | null;
  amount: number;
  typeName: string;
  dateIso: string;
}

export interface MessageExtra {
  /** 취소 시 실제 환불 금액(원). 0이면 규정상 환불 없음. */
  refundedAmount?: number;
}

/** 12/31(금) — 문자용 짧은 날짜 */
function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const weekday = ['일', '월', '화', '수', '목', '금', '토'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}/${d}(${weekday})`;
}

/** 사이트 주소를 짧게(https://www. 제외) — 예: abc-places.com */
function shortSite(): string | null {
  const url = siteUrl();
  return url ? url.replace(/^https?:\/\//, '').replace(/^www\./, '') : null;
}

/** 고객 문자 문구. 관리자 문자는 보내지 않는다(2026-11-23 운영자 결정 — 관리자 화면에서 확인). */
export function buildCustomerMessage(type: 'confirm' | 'cancel', info: BookingInfo, extra: MessageExtra = {}): string {
  const code = info.lookupCode ?? '-';
  const what = `${shortDate(info.dateIso)} ${info.typeName}`;

  if (type === 'confirm') {
    const site = shortSite();
    return [`[${SMS_BRAND}] 예약확정 ${code}`, what, ...(site ? [`조회·취소 ${site}`] : [])].join('\n');
  }

  const refunded = extra.refundedAmount ?? 0;
  return [
    `[${SMS_BRAND}] 예약취소 ${code}`,
    what,
    refunded > 0 ? `환불 ${refunded.toLocaleString('ko-KR')}원` : '환불 없음(규정)',
  ].join('\n');
}
