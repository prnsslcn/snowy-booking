/**
 * 고객 알림 문구 — 카카오 알림톡(2026-11-30 전환).
 *
 * 왜 알림톡: 솔라피는 문자(SMS·LMS·MMS) 발송 키에 '직접 지정한 고정 IP'를 요구하고(클라우드 대역·0.0.0.0/0 불인정),
 * Vercel 서버는 나가는 IP가 고정이 아니다. 알림톡은 이 제한이 없다(솔라피 권한 가이드).
 *
 * ⚠️ 아래 템플릿 문구는 카카오에 심사·승인받은 문구와 **한 글자도 다르면 안 된다**(띄어쓰기·줄바꿈 포함).
 *    문구를 바꾸려면 카카오 템플릿을 새로 심사받고 새 템플릿 ID 로 교체한 뒤 여기 문구도 같이 바꾼다.
 *    버튼(예약 조회 → https://www.abc-places.com/booking/lookup)은 템플릿에 등록돼 있어 보낼 때 따로 넣지 않는다.
 * 유닛 번호는 현장 배정이라 넣지 않는다.
 *
 * (2026-12-06 승인) 카카오에는 강조표기형으로 등록 — 첫 줄('[스노위 카바나·카라반] 예약이 …되었습니다.')이 강조 제목,
 * 보조 문구 '예약 확정' / '예약 취소', 본문은 빈 줄 다음부터. 발송은 templateId + 변수만 보내므로 아래 문구는 발송 이력용 사본이다.
 */

import { formatDateKorean, formatWon } from '@/lib/format';

export type AlimtalkKind = 'confirm' | 'cancel';

/** 카카오에 등록할(된) 템플릿 본문. #{변수} 는 보낼 때 채운다 */
export const ALIMTALK_TEMPLATES: Record<AlimtalkKind, string> = {
  confirm: [
    '[스노위 카바나·카라반] 예약이 확정되었습니다.',
    '',
    '예약번호: #{예약번호}',
    '이용일: #{이용일} 10:00~17:00',
    '상품: #{상품}',
    '결제 금액: #{금액}',
    '',
    '취소 규정: 이용 2일 전까지 100% · 1일 전 50% · 당일 환불 불가',
    '※ 스노위랜드 입장권은 포함되어 있지 않습니다.',
  ].join('\n'),
  cancel: [
    '[스노위 카바나·카라반] 예약이 취소되었습니다.',
    '',
    '예약번호: #{예약번호}',
    '이용일: #{이용일}',
    '상품: #{상품}',
    '#{환불안내}',
  ].join('\n'),
};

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

export interface CustomerMessage {
  kind: AlimtalkKind;
  /** 템플릿 변수 — 솔라피 kakaoOptions.variables 그대로 */
  variables: Record<string, string>;
  /** 변수를 채운 실제 본문(발송 이력·확인용) */
  text: string;
}

/** 고객 알림 문구. 관리자 알림은 보내지 않는다(2026-11-23 운영자 결정 — 관리자 화면에서 확인). */
export function buildCustomerMessage(kind: AlimtalkKind, info: BookingInfo, extra: MessageExtra = {}): CustomerMessage {
  const base: Record<string, string> = {
    '#{예약번호}': info.lookupCode ?? '-',
    '#{이용일}': formatDateKorean(info.dateIso),
    '#{상품}': info.typeName,
  };
  let variables: Record<string, string>;
  if (kind === 'confirm') {
    variables = { ...base, '#{금액}': formatWon(info.amount) };
  } else {
    const refunded = extra.refundedAmount ?? 0;
    variables = {
      ...base,
      '#{환불안내}':
        refunded > 0 ? `환불 ${formatWon(refunded)} (카드사에 따라 영업일 기준 3~5일 소요)` : '취소 규정에 따라 환불 금액이 없습니다.',
    };
  }
  const text = Object.entries(variables).reduce((t, [k, v]) => t.split(k).join(v), ALIMTALK_TEMPLATES[kind]);
  return { kind, variables, text };
}
