import { ANONYMOUS, loadTossPayments } from '@tosspayments/tosspayments-sdk';

/**
 * 토스 결제창(v2 payment) 호출 — grill-booking 과 같은 방식(2026-11-29, 결제위젯에서 전환).
 *
 * 키: **API 개별 연동 키**(클라이언트 test_ck_/live_ck_, 시크릿 test_sk_/live_sk_). MID 마다 따로 발급되므로
 * 개발자센터에서 스노위 MID 를 골라 그 키를 쓴다(grill 의 MID abcbbq2pkt 키 금지). 결제위젯 키(gck/gsk)는 쓰지 않는다.
 * 위젯은 간편결제를 넣으려면 토스 결제 Pro 플랜이 필요해서, 카드 결제창(flowMode DEFAULT — 카드사·간편결제를 결제창 안에서 고름)으로 바꿨다.
 *
 * 성공 → successUrl(paymentKey·orderId·amount) → 서버 confirm 재검증.
 * 실패·취소 → failUrl(?orderId) → 선점 즉시 반환. 손님이 결제창을 닫으면 여기서 USER_CANCEL 로 throw.
 */
export async function requestTossPayment(params: {
  amount: number;
  orderId: string;
  orderName: string;
  customerName: string;
  customerMobilePhone?: string;
}): Promise<void> {
  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;
  if (!clientKey) throw new Error('NEXT_PUBLIC_TOSS_CLIENT_KEY 가 설정되지 않았습니다.');

  const tossPayments = await loadTossPayments(clientKey);
  const payment = tossPayments.payment({ customerKey: ANONYMOUS }); // 비회원 결제
  const origin = window.location.origin;

  await payment.requestPayment({
    method: 'CARD', // 신용·체크카드 + 간편결제(토스페이·카카오페이 등 — 결제창 안에서 선택)
    amount: { currency: 'KRW', value: params.amount }, // 서버 선점 금액(권위) — 서버 confirm 이 다시 검증
    orderId: params.orderId,
    orderName: params.orderName,
    successUrl: `${origin}/booking/success`,
    failUrl: `${origin}/booking/fail?orderId=${encodeURIComponent(params.orderId)}`,
    customerName: params.customerName,
    ...(params.customerMobilePhone ? { customerMobilePhone: params.customerMobilePhone } : {}),
    card: {
      useEscrow: false,
      flowMode: 'DEFAULT',
      useCardPoint: false,
      useAppCardOnly: false,
    },
  });
}
