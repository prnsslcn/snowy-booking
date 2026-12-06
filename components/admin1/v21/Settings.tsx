'use client';

/*
  /admin1 운영 설정 — Dashboard v21 pages/Account.jsx 구조:
  1열: 영업 상태 카드(영업 종료하기 → 안내 문구 아코디언 → 영업 종료) · 시즌 운영 기간 · 공지 → '성수기 및 공휴일 설정' 구분 → 성수기 · 공휴일.
  동작은 기존 /admin/settings(SettingsForm · PeakHolidayManager) 그대로 —
  저장 버튼 없음: 스위치·날짜는 바꾸면 바로, 글자 칸은 칸을 벗어날 때 저장(saveSettingsAction 은 설정 전체를 한 번에).
*/

import { useRouter } from 'next/navigation';
import { useId, useRef, useState, useTransition, type ReactNode } from 'react';

import { BTN, CARD, CARD_HEAD, CHIP, H3, RV } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { css, cx, PageHead, Toggle } from '@/components/admin1/v21/ui';
import { DatePicker } from '@/components/ui/DatePicker';
import { confirmDialog } from '@/components/ui/Dialog';
import { addHolidayAction, addPeakAction, deleteHolidayAction, deletePeakAction, importHolidaysAction, saveSettingsAction, type SettingsInput } from '@/lib/admin/config-actions';
import { BOOKING_WINDOW_KO } from '@/lib/policy/booking-window';

type Peak = { id: string; name: string; from: string; to: string };
type Holiday = { date: string; name: string; source: string };
type Msg = { kind: 'ok' | 'error'; text: string } | null;

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const dot = (iso: string) => iso.replaceAll('-', '. ');

/** 레퍼런스 .field — 이름 + 칸 */
const LABEL = 'grid gap-[7px] text-[13px] font-medium text-x-ink-2';
const TEXT_INPUT =
  'h-11 w-full min-w-0 rounded-[14px] bg-x-soft px-4 text-[14px] font-normal text-x-ink outline-none [transition:box-shadow_.2s,background_.2s] placeholder:text-x-muted focus:bg-white focus:shadow-[inset_0_0_0_1.5px_var(--color-x-blue)]';
const HINT = 'text-xs font-normal text-x-muted';
/** 남색 카드 안 글자 칸 */
const DARK_INPUT = 'bg-white/[.12] text-white placeholder:text-white/50 focus:bg-white/[.18] focus:shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.55)]';
/** 아코디언 — 요금 자물쇠(Pricing.tsx)와 같은 곡선·줄마다 차례로 흐림이 걷히며 떠오름 */
const OPEN_EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]';
const rowIn = (open: boolean, i: number, extra?: string) => ({
  className: cx(extra, '[transition:opacity_.7s,transform_.7s,filter_.7s]', OPEN_EASE, open ? 'translate-y-0 opacity-100 blur-[0px]' : '-translate-y-1.5 opacity-0 blur-[3px]'),
  style: { transitionDelay: open ? `${180 + i * 70}ms` : '0ms' },
});
/** 레퍼런스 .acct-row */
const ROW = 'flex items-center justify-between gap-3.5 border-b border-x-line py-[11px] last:border-b-0';

function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p role={msg.kind === 'error' ? 'alert' : 'status'} className={cx('mt-3 rounded-[14px] px-3.5 py-2.5 text-[13px] [animation:x-rise_.35s_var(--ease-x)_backwards]', msg.kind === 'error' ? 'bg-x-red-bg text-x-red' : 'bg-x-blue-bg text-x-blue')}>
      {msg.text}
    </p>
  );
}

function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  function act<R extends { ok: boolean; error?: string }>(fn: () => Promise<R>, ok: string | ((r: R) => string), after?: () => void) {
    setMsg(null);
    start(async () => {
      const r = await fn();
      if (r.ok) after?.();
      setMsg(r.ok ? { kind: 'ok', text: typeof ok === 'function' ? ok(r) : ok } : { kind: 'error', text: r.error ?? '처리하지 못했습니다.' });
      router.refresh();
    });
  }
  return { pending, msg, act };
}

export function Settings1({
  initial,
  year,
  defaults,
  peaks,
  holidays,
  range,
}: {
  initial: SettingsInput;
  year: string;
  defaults: { title: string; message: string };
  peaks: Peak[];
  holidays: Holiday[];
  range: { from: string; to: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [s, setS] = useState(initial);
  // 마지막으로 저장된 값 — 글자 칸은 이것과 달라졌을 때만 칸을 벗어나며 저장
  const saved = useRef(initial);
  const [toast, setToast] = useState<Msg>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const y = (t: string) => t.replaceAll('{year}', year);

  const save = (next: SettingsInput) => {
    setS(next);
    if (JSON.stringify(next) === JSON.stringify(saved.current)) return;
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
    start(async () => {
      const r = await saveSettingsAction(next);
      if (r.ok) {
        saved.current = next;
        setToast({ kind: 'ok', text: '저장했습니다.' });
        timer.current = setTimeout(() => setToast(null), 1800);
      } else {
        setToast({ kind: 'error', text: r.error });
        setS(saved.current); // 실패하면 저장된 값으로 되돌림
      }
      router.refresh();
    });
  };
  const set = <K extends keyof SettingsInput>(k: K, v: SettingsInput[K]) => save({ ...s, [k]: v });
  const setN = <K extends keyof SettingsInput['notice']>(k: K, v: SettingsInput['notice'][K]) => save({ ...s, notice: { ...s.notice, [k]: v } });
  const type = <K extends keyof SettingsInput>(k: K, v: SettingsInput[K]) => setS((p) => ({ ...p, [k]: v }));
  const commit = () => save(s);

  const toggleClosed = async (v: boolean) => {
    const ok = await confirmDialog(v ? '영업 종료를 켤까요?\n홈 · 예약 화면이 영업 종료 안내로 바뀌고 새 예약이 막힙니다.' : '영업 종료를 끄고 다시 예약을 받을까요?', {
      confirmLabel: v ? '영업 종료' : '다시 열기',
      danger: v,
    });
    if (ok) {
      set('businessClosed', v);
      setClosing(false);
    }
  };

  const closed = s.businessClosed;
  const closeId = useId();
  const [closing, setClosing] = useState(false);
  // 영업 종료 중이면 안내 문구를 늘 펼쳐 둔다
  const panel = closed || closing;

  return (
    <>
      <PageHead title="운영 설정" />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px] compact:gap-3.5">
        {/* (2026-12-06) 화면 폭과 관계없이 1열 — 영업 상태 · 시즌 · 공지 → 구분선 → 성수기 · 공휴일 */}
        <div className="contents">
          {/*
            영업 상태 — 레퍼런스 acct-plan 자리(단색). (2026-12-06) 영업 종료 안내 문구 칸을 이 카드 안으로 숨김:
            '영업 종료하기'를 누르면 아코디언(요금 자물쇠·손님 홈 '자세히 보기'와 같은 grid-rows 0fr→1fr)으로
            안내 제목·내용이 펼쳐지고, 맨 아래 빨간 '영업 종료'로 확정. 영업 종료 중에는 문구를 늘 펼쳐 두고 '다시 열기'
          */}
          <section className={cx(CARD, 'flex flex-col items-start gap-2.5 text-white', closed ? 'bg-x-solid' : 'bg-x-blue')} style={css({ '--d': '0ms' })}>
            <span className={cx('grid size-[42px] place-items-center rounded-full bg-white/20', RV)} style={css({ '--i': 0 })}>
              <Icon name={closed ? 'lock' : 'snow'} size={20} />
            </span>
            <h3 className={cx('text-[21px] font-semibold tracking-[-0.02em]', RV)} style={css({ '--i': 1 })}>
              {closed ? '영업 종료 중' : '영업 중'}
            </h3>
            <p className={cx('text-[13.5px] text-white/[.78]', RV)} style={css({ '--i': 2 })}>
              {closed ? '홈 · 예약 화면이 영업 종료 안내(/off)로 바뀌고 새 예약이 막혀 있습니다.' : '켜면 홈 · 예약 화면이 영업 종료 안내(/off)로 바뀌고 새 예약이 막힙니다. 시설 소개는 그대로 보입니다.'}
            </p>
            {closed ? (
              <button type="button" disabled={pending} className={cx(BTN.sm, 'mt-1 bg-white text-x-ink hover:bg-x-blue-bg', RV)} style={css({ '--i': 3 })} onClick={() => toggleClosed(false)}>
                <Icon name="snow" size={15} /> 다시 열기
              </button>
            ) : (
              <button
                type="button"
                aria-expanded={closing}
                aria-controls={closeId}
                className={cx(BTN.sm, 'mt-1 bg-white text-x-ink hover:bg-x-blue-bg', RV)}
                style={css({ '--i': 3 })}
                onClick={() => setClosing(!closing)}
              >
                <Icon name="lock" size={15} /> 영업 종료하기
                <Icon name="chevronDown" size={15} className={cx('[transition:transform_.7s]', OPEN_EASE, closing && '[transform:rotate(180deg)]')} />
              </button>
            )}
            <div id={closeId} className={cx('-mt-2.5 grid w-full [transition:grid-template-rows_.9s]', OPEN_EASE, panel ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
              <div className="-m-1 overflow-hidden p-1" inert={!panel}>
                <div className="mt-2.5 grid gap-3.5 border-t border-white/20 pt-4">
                  <label {...rowIn(panel, 0, cx(LABEL, 'text-white'))}>
                    영업 종료 안내 제목
                    <input value={s.closedTitle} onChange={(e) => type('closedTitle', e.target.value)} onBlur={commit} placeholder={defaults.title} className={cx(TEXT_INPUT, DARK_INPUT)} />
                    <em className={cx(HINT, 'text-white/60 not-italic')}>비우면 기본 문구 · 미리보기: {y(s.closedTitle || defaults.title)}</em>
                  </label>
                  <label {...rowIn(panel, 1, cx(LABEL, 'text-white'))}>
                    영업 종료 안내 내용
                    <textarea
                      value={s.closedMessage}
                      onChange={(e) => type('closedMessage', e.target.value)}
                      onBlur={commit}
                      placeholder={defaults.message}
                      rows={4}
                      className={cx(TEXT_INPUT, DARK_INPUT, 'h-auto resize-y py-3 leading-relaxed')}
                    />
                    <em className={cx(HINT, 'text-white/60 not-italic')}>{'{year}'} 는 올해로 바뀝니다. 줄바꿈 그대로 보입니다. 글자 칸은 칸을 벗어나면 저장됩니다.</em>
                  </label>
                  {!closed && (
                    <div {...rowIn(panel, 2)}>
                      <button type="button" disabled={pending} className={cx(BTN.base, 'w-full bg-x-red text-white hover:bg-[#d13d42]')} onClick={() => toggleClosed(true)}>
                        <Icon name="lock" size={16} /> 영업 종료
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <div className="contents">
            {/* 시즌 운영 기간 */}
            <section className={CARD} style={css({ '--d': '160ms' })}>
              <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
                <h3 className={H3}>시즌 운영 기간</h3>
                <span className={CHIP.base}>{s.seasonFrom || s.seasonTo ? '지정됨' : '제한 없음'}</span>
              </header>
              <p className={cx('mt-1 text-[12.5px] text-x-muted', RV)} style={css({ '--i': 1 })}>
                이 기간 밖 날짜는 손님이 예약할 수 없습니다. 비우면 예약 가능 기간 {BOOKING_WINDOW_KO}만 적용.
              </p>
              <div className="mt-2 grid">
                <div className={cx(ROW, RV)} style={css({ '--i': 2 })}>
                  <strong className="text-sm font-medium">시작</strong>
                  <div className="w-[175px]">
                    <DatePicker value={s.seasonFrom} onChange={(v) => set('seasonFrom', v)} placeholder="제한 없음" clearable aria-label="시즌 시작" />
                  </div>
                </div>
                <div className={cx(ROW, RV)} style={css({ '--i': 3 })}>
                  <strong className="text-sm font-medium">끝</strong>
                  <div className="w-[175px]">
                    <DatePicker value={s.seasonTo} min={s.seasonFrom || undefined} onChange={(v) => set('seasonTo', v)} placeholder="제한 없음" clearable aria-label="시즌 끝" />
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        <div className="contents">
          {/* 공지 */}
          <section className={CARD} style={css({ '--d': '230ms' })}>
            <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
              <h3 className={H3}>공지</h3>
              <span className={s.notice.enabled ? CHIP.green : CHIP.base}>{s.notice.enabled ? '보이는 중' : '꺼짐'}</span>
            </header>
            <div className="mt-2 grid">
              <div className={cx(ROW, RV)} style={css({ '--i': 1 })}>
                <span className="grid min-w-0">
                  <strong className="text-sm font-medium">홈 첫 화면 한 줄</strong>
                  <em className="text-[12.5px] text-x-muted not-italic">기간을 비우면 계속 보입니다</em>
                </span>
                <Toggle on={s.notice.enabled} onChange={(v) => setN('enabled', v)} label="공지" />
              </div>
            </div>
            <div className="mt-2 grid gap-3">
              <label className={cx(LABEL, RV)} style={css({ '--i': 2 })}>
                제목
                <input
                  value={s.notice.title}
                  onChange={(e) => setS((p) => ({ ...p, notice: { ...p.notice, title: e.target.value } }))}
                  onBlur={commit}
                  placeholder="예: 12월 24일은 예약이 마감되었습니다"
                  className={TEXT_INPUT}
                />
              </label>
              <div className={cx('grid grid-cols-2 gap-2.5', RV)} style={css({ '--i': 3 })}>
                <span className={LABEL}>
                  보이기 시작
                  <DatePicker value={s.notice.from} onChange={(v) => setN('from', v)} placeholder="바로" clearable aria-label="공지 시작" />
                </span>
                <span className={LABEL}>
                  보이기 끝
                  <DatePicker value={s.notice.to} min={s.notice.from || undefined} onChange={(v) => setN('to', v)} placeholder="계속" clearable aria-label="공지 끝" />
                </span>
              </div>
            </div>
          </section>

          {/* 구분 — 아래는 주말 요금일을 정하는 설정 */}
          <h2 className="mt-4 flex items-center gap-4 text-[22px] font-bold tracking-[-0.02em] [animation:x-rise_.7s_var(--ease-x)_backwards] [animation-delay:calc(var(--base,0ms)+260ms)] settled:[animation-delay:0ms] after:h-px after:flex-1 after:bg-x-ink/30 after:content-['']">
            성수기 및 공휴일 설정
          </h2>
          <PeakCard peaks={peaks} />
          <HolidayCard holidays={holidays} range={range} />
        </div>
      </div>

      {(toast || pending) && (
        <p
          role={toast?.kind === 'error' ? 'alert' : 'status'}
          className={cx(
            'fixed bottom-6 left-1/2 z-[70] rounded-full px-4 py-2.5 text-[13px] font-medium text-white shadow-x-pop [transform:translateX(-50%)] [animation:x-pop-in_.35s_var(--ease-x-spring)_backwards]',
            toast?.kind === 'error' ? 'bg-x-red' : 'bg-x-solid',
          )}
        >
          {pending ? '저장 중…' : toast?.text}
        </p>
      )}
    </>
  );
}

/** 레퍼런스 .sessions li — 아이콘 칸 + 두 줄 + 오른쪽 동작 */
function Item({ i, icon, title, sub, children }: { i: number; icon: string; title: ReactNode; sub: ReactNode; children?: ReactNode }) {
  return (
    <li className={cx('flex items-center gap-3 py-2', RV)} style={css({ '--i': i })}>
      <span className="grid size-[38px] flex-none place-items-center rounded-xl bg-x-soft">
        <Icon name={icon} size={17} />
      </span>
      <span className="grid min-w-0 flex-1">
        <strong className="truncate text-[13.5px] font-medium">{title}</strong>
        <em className="truncate text-xs text-x-muted not-italic tabular-nums">{sub}</em>
      </span>
      {children}
    </li>
  );
}

function PeakCard({ peaks }: { peaks: Peak[] }) {
  const { pending, msg, act } = useAct();
  const [name, setName] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  return (
    <section className={CARD} style={css({ '--d': '300ms' })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <h3 className={H3}>성수기</h3>
        <span className={CHIP.base}>{peaks.length}</span>
      </header>
      <p className={cx('mt-1 text-[12.5px] text-x-muted', RV)} style={css({ '--i': 1 })}>
        기간 안에는 요일과 관계없이 매일 주말 요금(양 끝 포함).
      </p>
      <ul className="mt-2 grid gap-0.5">
        {peaks.map((p, k) => (
          <Item key={p.id} i={k + 2} icon="snow" title={p.name} sub={`${dot(p.from)} ~ ${dot(p.to)}`}>
            <button
              type="button"
              disabled={pending}
              className={cx(BTN.xs, BTN.soft)}
              onClick={async () => (await confirmDialog(`'${p.name}'을(를) 지울까요?`, { confirmLabel: '삭제', danger: true })) && act(() => deletePeakAction(p.id), '지웠습니다.')}
            >
              삭제
            </button>
          </Item>
        ))}
        {peaks.length === 0 && <li className="py-3 text-[13px] text-x-muted">등록된 성수기가 없습니다</li>}
      </ul>
      <form
        className={cx('mt-3 grid grid-cols-2 gap-2 border-t border-x-line pt-3.5', RV)}
        style={css({ '--i': peaks.length + 2 })}
        onSubmit={(e) => {
          e.preventDefault();
          act(() => addPeakAction(name, from, to), '추가했습니다.', () => {
            setName('');
            setFrom('');
            setTo('');
          });
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름 (예: 2027-28 동계 성수기)" aria-label="성수기 이름" className={cx(TEXT_INPUT, 'col-span-2')} />
        <DatePicker value={from} onChange={setFrom} aria-label="시작" placeholder="시작" />
        <DatePicker value={to} min={from || undefined} onChange={setTo} aria-label="끝" placeholder="끝" />
        <button type="submit" className={cx(BTN.sm, BTN.outline, 'col-span-2 w-full')} disabled={pending || !name || !from || !to}>
          <Icon name="plus" size={15} stroke={2.2} /> 성수기 추가
        </button>
      </form>
      <Note msg={msg} />
    </section>
  );
}

function HolidayCard({ holidays, range }: { holidays: Holiday[]; range: { from: string; to: string } }) {
  const { pending, msg, act } = useAct();
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  return (
    <section id="holidays" className={cx(CARD, 'scroll-mt-4')} style={css({ '--d': '370ms' })}>
      <header className={cx(CARD_HEAD, RV)} style={css({ '--i': 0 })}>
        <h3 className={H3}>공휴일</h3>
        <button
          type="button"
          disabled={pending}
          className={cx(BTN.xs, BTN.solid)}
          onClick={() => act(() => importHolidaysAction(), (r) => (r.ok && r.data ? `불러왔습니다 — ${r.data.total}일 중 새로 ${r.data.added}일 추가` : '불러왔습니다.'))}
        >
          <Icon name="download" size={14} /> {pending ? '불러오는 중…' : '공공데이터 불러오기'}
        </button>
      </header>
      <p className={cx('mt-1 text-[12.5px] text-x-muted', RV)} style={css({ '--i': 1 })}>
        오늘부터 {dot(range.to)}까지(불러오기도 이 기간만). 공휴일과 그 전날은 주말 요금. 임시공휴일은 직접 추가하거나 다시 불러오세요. 이미 있는 날짜는 덮어쓰지 않습니다.
      </p>
      <ul className="mt-2 grid max-h-[340px] gap-0.5 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {holidays.map((h, k) => (
          <Item
            key={h.date}
            i={Math.min(k, 8) + 2}
            icon="calendar"
            title={
              <>
                {h.name}
                {h.source === 'manual' && <span className="ml-1.5 text-[11px] font-medium text-x-blue-2">직접</span>}
              </>
            }
            sub={`${dot(h.date)} (${WEEK[new Date(`${h.date}T00:00:00Z`).getUTCDay()]})`}
          >
            <button
              type="button"
              disabled={pending}
              aria-label={`${h.name} 삭제`}
              className="grid size-8 flex-none place-items-center rounded-full text-x-muted [transition:background_.2s,color_.2s] hover:bg-x-red-bg hover:text-x-red"
              onClick={async () => (await confirmDialog(`${h.date} ${h.name}을(를) 지울까요?`, { confirmLabel: '삭제', danger: true })) && act(() => deleteHolidayAction(h.date), '지웠습니다.')}
            >
              <Icon name="x" size={15} />
            </button>
          </Item>
        ))}
        {holidays.length === 0 && <li className="py-3 text-[13px] text-x-muted">등록된 공휴일이 없습니다. 위 버튼으로 불러오세요</li>}
      </ul>
      <form
        className={cx('mt-3 grid grid-cols-2 gap-2 border-t border-x-line pt-3.5', RV)}
        style={css({ '--i': 9 })}
        onSubmit={(e) => {
          e.preventDefault();
          act(() => addHolidayAction(date, name), '추가했습니다.', () => {
            setDate('');
            setName('');
          });
        }}
      >
        <DatePicker value={date} min={range.from} max={range.to} onChange={setDate} aria-label="날짜" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="이름 (예: 임시공휴일)" aria-label="공휴일 이름" className={TEXT_INPUT} />
        <button type="submit" className={cx(BTN.sm, BTN.outline, 'col-span-2 w-full')} disabled={pending || !date || !name}>
          <Icon name="plus" size={15} stroke={2.2} /> 직접 추가
        </button>
      </form>
      <Note msg={msg} />
    </section>
  );
}
