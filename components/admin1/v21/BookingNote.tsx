'use client';

/*
  예약 메모(2026-12-07 대표 요청) — 관리자만 보는 메모. 예약 상세 오른쪽 '메모' 카드.
  고치면 저장 버튼이 켜지고, 저장하면 bookings.note 에 쓰고 기록(admin_actions 'note_edit')을 남긴다.
  Ctrl/Cmd + Enter 로도 저장. 비우고 저장하면 메모를 지운다. 손님 화면 · 알림톡에는 나가지 않는다.
*/

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { BTN, INPUT } from '@/components/admin1/v21/cls';
import { cx } from '@/components/admin1/v21/ui';
import { saveNoteAction } from '@/lib/admin/actions';
import { NOTE_MAX } from '@/lib/admin/labels';

export function BookingNote({ bookingId, note }: { bookingId: string; note: string | null }) {
  const router = useRouter();
  const [saved, setSaved] = useState(note ?? '');
  const [value, setValue] = useState(note ?? '');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pending, start] = useTransition();
  const changed = value.trim() !== saved.trim();

  const save = () => {
    if (!changed || pending) return;
    setMsg(null);
    start(async () => {
      const r = await saveNoteAction(bookingId, value);
      if (!r.ok) {
        setMsg({ kind: 'error', text: r.error });
        return;
      }
      const next = r.data?.note ?? '';
      setSaved(next);
      setValue(next);
      setMsg({ kind: 'ok', text: next ? '저장했습니다' : '메모를 지웠습니다' });
      router.refresh();
    });
  };

  return (
    <div className="grid gap-2.5">
      <textarea
        className={cx(INPUT, 'h-auto min-h-[110px] resize-y py-3 leading-relaxed')}
        value={value}
        maxLength={NOTE_MAX}
        placeholder="이 예약에 대해 남길 내용 (관리자만 봅니다)"
        onChange={(e) => {
          setValue(e.target.value);
          setMsg(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            save();
          }
        }}
        aria-label="예약 메모"
      />
      <div className="flex items-center gap-2">
        <p role={msg?.kind === 'error' ? 'alert' : 'status'} className={cx('flex-1 text-[12.5px]', msg?.kind === 'error' ? 'text-x-red' : msg ? 'text-x-blue' : 'text-x-muted')}>
          {msg?.text ?? (changed ? '저장하지 않은 내용이 있습니다' : `${value.length} / ${NOTE_MAX}자`)}
        </p>
        {changed && (
          <button type="button" className={cx(BTN.xs, BTN.ghost)} onClick={() => setValue(saved)} disabled={pending}>
            되돌리기
          </button>
        )}
        <button type="button" className={cx(BTN.sm, BTN.blue, 'disabled:cursor-not-allowed disabled:opacity-45')} onClick={save} disabled={!changed || pending}>
          {pending ? '저장 중…' : '저장'}
        </button>
      </div>
    </div>
  );
}
