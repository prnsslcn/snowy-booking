import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { StatCard, StatusChip } from '@/components/admin1/v21/Bookings';
import { BookingNote } from '@/components/admin1/v21/BookingNote';
import { PageHead } from '@/components/admin1/v21/ui';
import { CARD, CARD_HEAD, H3, RV } from '@/components/admin1/v21/cls';
import { css, cx } from '@/components/admin1/v21/util';
import { BookingActions } from '@/components/admin/BookingActions';
import { OnSiteActions } from '@/components/admin/OnSiteActions';
import { requireAdmin } from '@/lib/admin/auth';
import { getBooking } from '@/lib/admin/bookings';
import { PAYMENT_STATUS_LABEL, unitOrType } from '@/lib/admin/labels';
import { formatDateKorean, formatDateTimeKorean, formatPhone, formatWon } from '@/lib/format';
import { refundAmount, refundRate } from '@/lib/policy/refund';

export const metadata: Metadata = { title: '예약 상세' };
export const dynamic = 'force-dynamic';

const ACTION_LABEL: Record<string, string> = {
  cancel_policy: '규정대로 취소',
  cancel_full_refund: '전액 환불',
  refund_retry: '환불 재시도',
  refund_failed: '토스 취소 실패',
  manual_refund: '계좌 직접 환불 기록',
  check_in: '입실 처리',
  check_out: '퇴실 처리',
  undo_check: '입실 · 퇴실 되돌리기',
  reassign_unit: '유닛 변경',
  swap_units: '유닛 맞바꾸기',
  seat: '현장 배정 · 입실(자리 이동)',
  register_special: '특수 등록',
  cancel_special: '특수 등록 취소',
  note_edit: '메모 수정',
};
const NOTI_LABEL: Record<string, string> = { confirm: '예약 확정', cancel: '취소 · 환불', reminder: '리마인더', change: '변경' };
const NOTI_STATUS: Record<string, string> = { sent: '발송', failed: '실패', skipped: '발송 안 함', pending: '대기' };
/** 레퍼런스 카드(.card) — 제목 줄 + 내용이 차례로 떠오름 */
function Card({ title, delay, children }: { title: string; delay: number; children: ReactNode }) {
  return (
    <section className={CARD} style={css({ '--d': `${delay}ms` })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <h3 className={H3}>{title}</h3>
      </header>
      <div className={cx('mt-2.5', RV)} style={css({ '--i': 1 })}>
        {children}
      </div>
    </section>
  );
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-t border-x-line py-[11px] text-sm first:border-t-0">
          <dt className="flex-none text-x-muted">{k}</dt>
          <dd className="min-w-0 text-right break-all">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function BookingDetail1Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(); // 레이아웃 확인은 화면 이동(RSC) 요청에서 건너뛰어질 수 있어 화면마다 다시 확인
  const { id } = await params;
  const b = await getBooking(id);
  if (!b) notFound();

  const snap = (b.priceSnapshot ?? {}) as { rate_kind?: string };
  const err = b.cancelError as { code?: string; message?: string; at?: string } | null;
  const now = new Date();

  return (
    <>
      <PageHead title={b.guestName} crumbs={[{ label: '예약 관리', href: '/admin1/bookings' }, { label: `${formatDateKorean(b.date)} · ${unitOrType(b)}` }]}>
        <StatusChip b={b} />
      </PageHead>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px]">
        {err && (
          <section className={cx(CARD, 'bg-x-red-bg text-[13.5px] leading-normal text-x-red')} style={css({ '--d': '0ms' })}>
            <p className={RV} style={css({ '--i': 0 })}>
              <b>토스 취소 실패{err.code ? ` · ${err.code}` : ''}</b>
              <br />
              {err.message}
              {err.at && <span className="text-x-muted"> · {formatDateTimeKorean(err.at)}</span>}
            </p>
          </section>
        )}

        <div className="grid grid-cols-3 gap-[18px] @max-[900px]/main:grid-cols-1">
          <StatCard d="0ms" icon="wallet" label={`결제 금액${snap.rate_kind ? ` · ${snap.rate_kind === 'weekend' ? '주말' : '주중'} 요금` : ''}`} value={b.amount} kind="won" note={b.typeName} tone="dark" />
          <StatCard d="70ms" icon="calendar" label="이용일" text={formatDateKorean(b.date)} note="10:00~17:00" />
          <StatCard d="140ms" icon="key" label="예약번호" text={b.lookupCode ?? '—'} note={b.guestPhone ? formatPhone(b.guestPhone) : '—'} />
        </div>

        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-start gap-3 @max-[900px]/main:grid-cols-1">
        <div className="grid min-w-0 gap-3">
          <Card title="예약 정보" delay={90}>
            <Rows
              rows={[
                ['이용일', formatDateKorean(b.date)],
                ['상품', b.typeName],
                ['자리', b.unitLabel ?? (b.status === 'confirmed' ? '현장 배정 전' : '—')],
                ['예약자', b.guestName],
                ['휴대폰', b.guestPhone ? formatPhone(b.guestPhone) : '—'],
                ...(b.guestCount ? ([['인원', `${b.guestCount}명`]] as [string, ReactNode][]) : []),
                ['예약번호', b.lookupCode ? <span className="font-mono">{b.lookupCode}</span> : '—'],
                ['금액', `${formatWon(b.amount)}${snap.rate_kind ? ` (${snap.rate_kind === 'weekend' ? '주말' : '주중'} 요금)` : ''}`],
                ['주문번호', <span key="o" className="font-mono text-[12px]">{b.orderId}</span>],
                ['예약 시각', formatDateTimeKorean(b.createdAt)],
                ...(b.checkedInAt ? ([['입실', formatDateTimeKorean(b.checkedInAt)]] as [string, ReactNode][]) : []),
                ...(b.checkedOutAt ? ([['퇴실', formatDateTimeKorean(b.checkedOutAt)]] as [string, ReactNode][]) : []),
              ]}
            />
          </Card>

          {b.payments.length > 0 && (
            <Card title="결제" delay={180}>
              {b.payments.map((p, i) => (
                <Rows
                  key={i}
                  rows={[
                    ['상태', PAYMENT_STATUS_LABEL[p.status] ?? p.status],
                    ['수단', p.method ?? '—'],
                    ['금액', formatWon(p.amount)],
                    ['승인', p.approvedAt ? formatDateTimeKorean(p.approvedAt) : '—'],
                    ...(p.cancelledAt ? ([['취소', formatDateTimeKorean(p.cancelledAt)]] as [string, ReactNode][]) : []),
                  ]}
                />
              ))}
            </Card>
          )}

          {b.status === 'refunded' && (
            <Card title="환불" delay={240}>
              <Rows
                rows={[
                  ['환불 금액', formatWon(b.refundAmount ?? 0)],
                  ['방법', b.refundMethod === 'manual' ? '계좌 직접 환불' : b.refundMethod === 'toss' ? '토스 결제 취소' : '환불 없음'],
                  ['처리 시각', b.refundedAt ? formatDateTimeKorean(b.refundedAt) : '—'],
                  ...(b.manualRefundNote ? ([['메모', b.manualRefundNote]] as [string, ReactNode][]) : []),
                ]}
              />
            </Card>
          )}
        </div>

        <div className="grid min-w-0 gap-3 @max-[900px]/main:-order-1">
          {/* 메모(2026-12-07) — 오른쪽 맨 위, 관리자만 봄 */}
          <Card title="메모" delay={100}>
            <BookingNote bookingId={b.id} note={b.note} />
          </Card>

          <Card title="현장" delay={120}>
            <OnSiteActions bookingId={b.id} status={b.status} date={b.date} seat={b.unitLabel} boardPath="/admin1/board" />
          </Card>

          {b.source === 'online' ? (
            <Card title="취소 · 환불" delay={200}>
              <BookingActions bookingId={b.id} status={b.status} amount={b.amount} policyRefund={refundAmount(b.amount, b.date, now)} policyRate={refundRate(b.date, now)} />
            </Card>
          ) : (
            <Card title="특수 등록" delay={200}>
              <p className="text-x-muted">관리자가 등록한 무상 자리(S1 · S2)입니다. 등록 취소는 배치도에서 합니다.</p>
            </Card>
          )}

          <Card title="기록" delay={280}>
            {b.actions.length === 0 && b.notifications.length === 0 ? (
              <p className="text-x-muted">기록이 없습니다.</p>
            ) : (
              <ul className="grid gap-2.5 text-[13px]">
                {b.actions.map((a, i) => (
                  <li key={`a${i}`} className="flex justify-between gap-3">
                    <span>{ACTION_LABEL[a.action] ?? a.action}</span>
                    <span className="flex-none text-x-muted tabular-nums">{formatDateTimeKorean(a.createdAt)}</span>
                  </li>
                ))}
                {b.notifications.map((n, i) => (
                  <li key={`n${i}`} className="flex justify-between gap-3">
                    <span>
                      {n.channel === 'kakao_alimtalk' ? '알림톡' : '문자'} · {NOTI_LABEL[n.type] ?? n.type} ({n.recipient === 'admin' ? '관리자' : '고객'}) · {NOTI_STATUS[n.status] ?? n.status}
                    </span>
                    <span className="flex-none text-x-muted tabular-nums">{formatDateTimeKorean(n.sentAt ?? n.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        </div>
      </div>
    </>
  );
}
