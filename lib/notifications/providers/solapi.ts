import 'server-only';

import { createHmac, randomBytes } from 'node:crypto';

import { serverEnv } from '@/lib/env';
import type { NotificationSender } from '@/lib/notifications';

/**
 * 솔라피(Solapi) 카카오 알림톡 발송 어댑터. NotificationSender 계약 구현체.
 *
 * (2026-11-30) 문자(SMS/LMS)에서 알림톡으로 전환 — 솔라피는 문자 발송 키에 고정 IP 를 요구하는데
 * Vercel 은 나가는 IP 가 고정이 아니다. 알림톡은 IP 제한이 없다.
 * 실패 시 문자로 대신 보내기(대체발송)도 고정 IP 가 필요해 끈다(disableSms).
 *
 * 인증: HMAC-SHA256. signature = HMAC(date + salt, apiSecret) hex.
 */

const SOLAPI_API_BASE = 'https://api.solapi.com';

/** 솔라피 규격 인증 헤더 생성. */
function authHeader(): string {
  const date = new Date().toISOString();
  const salt = randomBytes(32).toString('hex');
  const signature = createHmac('sha256', serverEnv.solapiApiSecret)
    .update(date + salt)
    .digest('hex');
  return `HMAC-SHA256 apiKey=${serverEnv.solapiApiKey}, date=${date}, salt=${salt}, signature=${signature}`;
}

/** 하이픈·공백 제거 — 솔라피는 숫자만 받는다. */
function digits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export const solapiAlimtalkSender: NotificationSender = {
  async send(input) {
    const templateId = input.type === 'confirm' ? serverEnv.alimtalkTemplateConfirm : serverEnv.alimtalkTemplateCancel;
    const variables = (input.payload.variables ?? {}) as Record<string, string>;
    if (!input.to || !templateId) {
      return { status: 'failed', providerResponse: { error: 'EMPTY_RECIPIENT_OR_TEMPLATE' } };
    }

    try {
      const res = await fetch(`${SOLAPI_API_BASE}/messages/v4/send`, {
        method: 'POST',
        // 늦어도 결제 확정·환불 응답을 붙잡지 않게(실패는 이력에 '실패'로 남음)
        signal: AbortSignal.timeout(5_000),
        headers: {
          Authorization: authHeader(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            to: digits(input.to),
            ...(serverEnv.solapiSender ? { from: digits(serverEnv.solapiSender) } : {}),
            kakaoOptions: {
              pfId: serverEnv.alimtalkPfId,
              templateId,
              variables,
              disableSms: true,
            },
          },
        }),
      });
      const body = (await res.json()) as Record<string, unknown>;
      // 단건 접수 성공은 statusCode '2000'(또는 '2xxx'). 미존재 시 HTTP 상태로 판정.
      const code = body.statusCode != null ? String(body.statusCode) : '';
      const ok = res.ok && (code === '' || code.startsWith('2'));
      return { status: ok ? 'sent' : 'failed', providerResponse: body };
    } catch (error) {
      return { status: 'failed', providerResponse: { error: String(error) } };
    }
  },
};
