'use client';

/*
  /admin1 틀 — Dashboard v21 의 App.jsx(Shell·Main) · layout/Brand · TopBar · Sidebar 를 그대로 옮김(사이드바 아래 현장 배정 카드는 2026-12-02 뺌).
  모양은 레퍼런스 shell.css 를 규칙마다 Tailwind 클래스로 옮긴 것(키프레임은 app/admin1/admin1.css).
  등장 연출도 레퍼런스와 같다: 첫 진입 3.2초 동안 booting(패널이 올라오고 카드가 --base 560ms 뒤 차례로),
  화면을 옮기면 본문만 다시 내려앉고 3초 뒤 settled(새로 생기는 줄은 빠르게). 데이터·메뉴만 스노위 것.
*/

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { BADGE, CIRCLE, POP_H4 } from '@/components/admin1/v21/cls';
import { Icon } from '@/components/admin1/v21/Icon';
import { Avatar, css, cx, Menu, Popover, useToggle } from '@/components/admin1/v21/ui';
import { DialogHost } from '@/components/ui/Dialog';
import { createClient } from '@/lib/supabase/client';

export type Notice = { id: string; title: string; text: string; time: string; href: string; icon: string };

export type Prefs = { density: 'default' | 'compact' | 'focus'; reduced: boolean };
const PREFS_KEY = 'snowy-admin1:prefs';

type AppValue = { booting: boolean; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void };
const AppCtx = createContext<AppValue>({ booting: false, prefs: { density: 'default', reduced: false }, setPrefs: () => {} });
/** 레퍼런스 store 의 useApp 자리 — 첫 진입 여부·화면 설정 */
export const useApp = () => useContext(AppCtx);

/** 위 탭(레퍼런스 TABS 자리) */
const TABS = [
  { href: '/admin1', label: '대시보드' },
  { href: '/admin1/board', label: '현장 배정' },
  { href: '/admin1/bookings', label: '예약 관리' },
  { href: '/admin1/calendar', label: '운영 달력' },
  { href: '/admin1/sales', label: '매출' },
];

/** HOME 묶음 아래 링크(레퍼런스 Legacy Statement · Projection · Account 자리) */
const HOME_LINKS = [
  { href: '/admin1/units', label: '유닛·점검', icon: 'home', en: 'Units & Maintenance' },
  { href: '/admin1/pricing', label: '요금', icon: 'tag', en: 'Pricing' },
  { href: '/admin1/settings', label: '운영 설정', icon: 'settings', en: 'Settings' },
];

function isOn(pathname: string, href: string) {
  return href === '/admin1' ? pathname === '/admin1' : pathname === href || pathname.startsWith(`${href}/`);
}

function useLogout() {
  const router = useRouter();
  return async () => {
    await createClient().auth.signOut();
    router.replace('/admin/login');
    router.refresh();
  };
}

/* ───────── Brand: 조각들이 돌며 들어오고, 이름이 닦이듯 나타남 ───────── */
const BLOB = '[transform-box:fill-box] origin-center animate-x-blob-in [animation-delay:calc(.1s+var(--k)*.08s)]';

function Brand() {
  return (
    <Link
      href="/admin1"
      className="group sticky top-3.5 z-40 flex items-center gap-2.5 self-start justify-self-start rounded-[14px] bg-x-frame py-1 pr-1.5 [grid-area:brand]"
      aria-label="Snowy Admin — 대시보드로"
    >
      <svg className="size-9 overflow-visible [transition:transform_.6s_var(--ease-x-spring)] group-hover:[transform:rotate(90deg)]" viewBox="0 0 32 32" aria-hidden="true">
        <circle className={BLOB} style={css({ '--k': 0 })} cx="10.5" cy="10.5" r="7.5" fill="#1f4469" />
        <circle className={BLOB} style={css({ '--k': 1 })} cx="21.5" cy="10.5" r="7.5" fill="#3f6d9c" />
        <circle className={BLOB} style={css({ '--k': 3 })} cx="10.5" cy="21.5" r="7.5" fill="#3f6d9c" />
        <circle className={BLOB} style={css({ '--k': 2 })} cx="21.5" cy="21.5" r="7.5" fill="#1f4469" />
        <g className={BLOB} style={css({ '--k': 4 })} stroke="#fff" strokeWidth="1.6" strokeLinecap="round">
          <path d="M16 10.5v11M11.2 13.2l9.6 5.6M11.2 18.8l9.6-5.6" />
        </g>
      </svg>
      <span className="inline-block text-[22px] font-semibold tracking-[-0.02em] [clip-path:inset(0_0_0_0)] animate-x-wipe-in max-[1020px]:hidden">Snowy Admin</span>
    </Link>
  );
}

/* ───────── TopBar: 회색 알약 탭 아래로 남색 알약이 미끄러짐 + 설정·알림·계정 ───────── */
const TOOL = 'size-[52px] [animation:x-pop-in_.6s_var(--ease-x-spring)_both] [animation-delay:calc(.5s+var(--i)*.08s)] max-[720px]:size-11';

function TopBar({ onMenu, email, notices }: { onMenu: () => void; email: string; notices: Notice[] }) {
  const pathname = usePathname();
  const nav = useRef<HTMLElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  const bell = useToggle();
  const me = useToggle();
  const logout = useLogout();
  const active = TABS.find((t) => isOn(pathname, t.href))?.href;
  // 유닛·점검 · 요금 · 운영 설정 화면에서는 위 탭 5개 대신 그 화면 영어 이름(2026-12-02)
  const titled = HOME_LINKS.find((l) => isOn(pathname, l.href));
  const [read, setRead] = useState<Set<string>>(() => new Set());
  const unread = notices.filter((n) => !read.has(n.id)).length;

  useLayoutEffect(() => {
    const place = () => {
      const btn = nav.current?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
      const el = ind.current;
      if (!el || !nav.current) return;
      if (!btn) {
        el.style.opacity = '0';
        return;
      }
      el.style.opacity = '1';
      el.style.width = `${btn.offsetWidth}px`;
      el.style.transform = `translateX(${btn.offsetLeft}px)`;
      const n = nav.current;
      if (n.scrollWidth > n.clientWidth) n.scrollTo({ left: btn.offsetLeft - 20, behavior: 'smooth' });
    };
    place();
    const ro = new ResizeObserver(place);
    if (nav.current) ro.observe(nav.current);
    return () => ro.disconnect();
  }, [active]);

  return (
    <header className="sticky top-0 z-30 -mt-3.5 flex min-w-0 items-center gap-4 bg-x-frame pt-4 pb-0.5 [grid-area:top] before:pointer-events-none before:absolute before:inset-y-0 before:-right-[22px] before:-left-[100vw] before:-z-[1] before:bg-x-frame before:content-[''] max-[720px]:flex-wrap max-[720px]:gap-2.5 max-[720px]:before:-right-3">
      {/* 화면 맨 위에 붙고(-mt + pt 로 제자리 유지), 흰 바탕을 왼쪽 로고 칸·오른쪽 여백까지 넓혀 스크롤되는 본문이 비치지 않게(2026-12-02) */}
      <button type="button" className={cx(CIRCLE.base, CIRCLE.soft, 'hidden max-[1020px]:-order-1 max-[1020px]:inline-grid')} onClick={onMenu} aria-label="메뉴 열기">
        <Icon name="menu" size={20} />
      </button>

      {/* 탭이 다 들어가는 폭(900px+)에서는 잘라내지 않음 — 남색 알약이 끝 탭에서 튕겨 나갔다 돌아올 때 잘리지 않게. 좁은 화면만 가로 스크롤.
          폰(<720)은 둘째 줄을 화면 좌우 끝까지: 왼쪽 74px = 로고 칸 42 + 칸 사이 20 + 바깥 여백 12, 오른쪽 12 — 안쪽 여백 12 (2026-12-02).
          탭 좌우 여백 = clamp(9px, 12.5vw − 35px, 20px): 폰 폭(360~430)과 상관없이 마지막 '매출' 탭이 오른쪽 끝에 약 31px 걸쳐 보여 옆으로 밀 수 있다는 걸 알게 함 */}
      {titled ? (
        <h1
          key={titled.href}
          className="min-w-0 truncate text-[34px] leading-[52px] font-bold tracking-[-0.03em] animate-x-rise max-[1280px]:text-[30px] max-[720px]:order-3 max-[720px]:ml-[-48px] max-[720px]:w-[calc(100%+48px)] max-[720px]:text-[26px] max-[720px]:leading-tight"
        >
          {titled.en}
        </h1>
      ) : (
      <nav className="relative isolate flex min-w-0 gap-2 overflow-x-auto p-0.5 [scrollbar-width:none] max-[720px]:order-3 max-[720px]:-mr-3 max-[720px]:ml-[-74px] max-[720px]:w-[calc(100%+86px)] max-[720px]:max-w-none max-[720px]:px-3 min-[900px]:overflow-visible [&::-webkit-scrollbar]:hidden" ref={nav} aria-label="주요 메뉴">
        <span
          className="absolute top-0.5 left-0 -z-[1] h-[52px] rounded-full bg-x-blue [transition:transform_.55s_var(--ease-x-spring),width_.5s_var(--ease-x),opacity_.3s] animate-x-ind-in max-[720px]:h-11"
          ref={ind}
          aria-hidden="true"
        />
        {TABS.map((t, i) => {
          const on = active === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              data-tab={t.href}
              className={cx(
                // backwards(채우지 않음): 채우면 탭마다 자기 층이 생겨 아래로 미끄러지는 남색 알약을 가린다(레퍼런스 주석)
                "relative inline-flex h-[52px] flex-none items-center rounded-full px-[22px] text-[15.5px] font-medium whitespace-nowrap [transition:color_.35s] [animation:x-rise_.6s_var(--ease-x)_backwards] [animation-delay:calc(.3s+var(--i)*.06s)] before:absolute before:inset-0 before:-z-[2] before:rounded-[inherit] before:bg-x-soft before:[transition:background_.25s] before:content-[''] max-[1280px]:px-[17px] max-[1280px]:text-[14.5px] max-[720px]:h-11 max-[720px]:px-[clamp(9px,calc(12.5vw-35px),20px)] max-[720px]:text-[14px]",
                on ? 'text-white' : 'text-x-tab hover:text-x-ink hover:before:bg-x-soft-2',
              )}
              style={css({ '--i': i })}
              aria-current={on ? 'page' : undefined}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      )}

      <div className="ml-auto flex items-center gap-2.5">
        <div className="relative">
          <button
            type="button"
            className={cx(CIRCLE.base, CIRCLE.soft, TOOL, unread > 0 && '[&_svg]:origin-[50%_15%] [&_svg]:animate-x-bell', bell.open && CIRCLE.open)}
            onClick={bell.toggle}
            aria-label={unread ? `알림 ${unread}건` : '알림'}
            style={css({ '--i': 1 })}
          >
            <Icon name="bell" size={20} />
            {unread > 0 && <span className={BADGE}>{unread}</span>}
          </button>
          <Popover open={bell.open} onClose={bell.close} className="w-[340px] p-2.5 max-[720px]:w-[min(340px,calc(100vw-24px))]">
            <div className="flex items-center justify-between px-2 pt-1.5 pb-2.5">
              <h4 className={POP_H4}>알림</h4>
              {unread > 0 && (
                <button type="button" className="text-[12.5px] font-medium text-x-blue" onClick={() => setRead(new Set(notices.map((n) => n.id)))}>
                  모두 읽음
                </button>
              )}
            </div>
            {notices.length === 0 ? (
              <p className="px-2.5 pt-1.5 pb-3 text-[13px] text-x-muted">새 알림이 없습니다.</p>
            ) : (
              <ul className="grid gap-0.5">
                {notices.map((n, j) => {
                  const isUnread = !read.has(n.id);
                  return (
                    <li key={n.id} className="[animation:x-rise_.4s_var(--ease-x)_both] [animation-delay:calc(var(--i)*40ms)]" style={css({ '--i': j })}>
                      <Link
                        href={n.href}
                        className="flex w-full items-start gap-3 rounded-[14px] p-2.5 text-left [transition:background_.15s] hover:bg-x-soft"
                        onClick={() => {
                          setRead((s) => new Set(s).add(n.id));
                          bell.close();
                        }}
                      >
                        <span className="grid size-9 flex-none place-items-center rounded-xl bg-x-blue-bg text-x-blue">
                          <Icon name={n.icon} size={17} />
                        </span>
                        <span className="grid min-w-0 flex-1">
                          <strong className={cx('text-[13.5px]', isUnread ? 'font-semibold' : 'font-medium')}>{n.title}</strong>
                          <span className="text-[12.5px] text-x-muted">{n.text}</span>
                        </span>
                        <em
                          className={cx(
                            'text-[11.5px] text-x-faint not-italic',
                            isUnread && "after:mt-1.5 after:ml-auto after:block after:size-2 after:rounded-full after:bg-x-blue after:animate-x-pulse after:content-['']",
                          )}
                        >
                          {n.time}
                        </em>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Popover>
        </div>

        <div className="relative">
          <button
            type="button"
            className={cx(
              'flex items-center gap-3 rounded-full py-[3px] pr-3.5 pl-[3px] text-left [transition:background_.25s] animate-x-slide-left hover:bg-x-soft max-[1280px]:pr-[3px]',
              me.open && 'bg-x-soft',
            )}
            onClick={me.toggle}
            aria-label="계정 메뉴"
          >
            <Avatar name={email.toUpperCase()} size={46} />
            <span className="grid max-[1280px]:hidden">
              <strong className="text-[15px] font-semibold">관리자</strong>
              <span className="text-[12.5px] text-x-muted">{email}</span>
            </span>
          </button>
          <Popover open={me.open} onClose={me.close}>
            <Menu
              onDone={me.close}
              items={[
                { label: '운영 설정', icon: 'settings', href: '/admin1/settings' },
                { label: '이전 관리자 화면', icon: 'statement', href: '/admin', external: true },
                { label: '손님 사이트 열기', icon: 'globe', href: '/', external: true },
                { divider: true },
                { label: '로그아웃', icon: 'logout', danger: true, onClick: logout },
              ]}
            />
          </Popover>
        </div>
      </div>
    </header>
  );
}

/* ───────── Sidebar: 인사말(단어별) · HOME(개요 + 펼침) — 바로가기·현장 배정 카드는 2026-12-02 뺌 ───────── */
const SIDE_LABEL = 'mt-5 mb-2 ml-1 text-[11.5px] font-medium tracking-[0.08em] text-x-faint animate-x-fade-in [animation-delay:calc(.6s+var(--k)*.06s)]';
const SIDE_ITEM =
  'flex h-11 items-center gap-3 rounded-full px-4 text-left text-[15px] [transition:background_.25s,color_.25s,transform_.3s_var(--ease-x)] animate-x-slide-right [animation-delay:calc(.6s+var(--k)*.06s)]';
const SIDE_ON = 'bg-x-solid text-white';
const SIDE_OFF = 'text-x-ink-2 hover:bg-x-soft hover:[transform:translateX(3px)]';

function Sidebar({ onNavigate, drawer }: { onNavigate: () => void; drawer: boolean }) {
  const pathname = usePathname();
  // '개요' 하위 목록은 처음부터 펼쳐 둠(2026-12-02) — 화살표로 접을 수 있음
  const [open, setOpen] = useState(true);
  // 첫 진입(booting) 때는 하위 목록도 다른 메뉴와 같은 흐름으로 '개요' 다음 차례에
  const { booting } = useApp();
  // 이스터에그(운영자 2026-12-02) — 공유 계정이라 성별 없는 호칭
  const hello = 'Welcome back, Commander'.split(' ');
  // '개요' = 위 탭 다섯 화면(대시보드·현장 배정·예약 관리·운영 달력·매출) 묶음 — 그중 하나면 켜짐(레퍼런스 Overview 와 같게, 2026-12-02 되돌림)
  const overviewOn = TABS.some((t) => isOn(pathname, t.href));
  let k = 0;


  return (
    <aside
      className={cx(
        'sticky top-[68px] flex max-h-[calc(100vh-82px)] min-h-0 flex-col self-start overflow-y-auto pt-2 [grid-area:side] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        // 태블릿 이하: 왼쪽에서 밀려 나오는 서랍
        'max-[1020px]:fixed max-[1020px]:top-0 max-[1020px]:bottom-0 max-[1020px]:self-stretch max-[1020px]:left-0 max-[1020px]:z-[90] max-[1020px]:max-h-none max-[1020px]:w-[300px] max-[1020px]:bg-x-frame max-[1020px]:px-[22px] max-[1020px]:pt-7 max-[1020px]:pb-[22px] max-[1020px]:shadow-x-pop max-[1020px]:[transition:transform_.45s_var(--ease-x)]',
        drawer ? 'max-[1020px]:[transform:none]' : 'max-[1020px]:[transform:translateX(calc(-100%-120px))]',
        // 집중 보기: 손이 가기 전까지 흐리게
        'min-[1021px]:[transition:opacity_.45s_var(--ease-x),filter_.45s_var(--ease-x)] focusview:min-[1021px]:not-hover:not-focus-within:opacity-30 focusview:min-[1021px]:not-hover:not-focus-within:grayscale',
        // 한 화면 맞춤: 틀 안에서 늘어남
        'fit:relative fit:top-auto fit:max-h-none fit:self-stretch',
      )}
      aria-label="사이드바"
    >
      <div>
        <h2 className="text-[30px] leading-[1.12] font-medium tracking-[-0.035em] max-[1280px]:text-[32px]" aria-label={hello.join(' ')}>
          {hello.map((w, i) => (
            <Fragment key={`${w}-${i}`}>
              <span className="inline-block animate-x-word-in [animation-delay:calc(.35s+var(--i)*.09s)]" style={css({ '--i': i })} aria-hidden="true">
                {w}
              </span>
              {i < hello.length - 1 ? ' ' : ''}
            </Fragment>
          ))}
        </h2>
        {/* 인사말 아래 구분선 — 왼쪽부터 그어지며 등장(2026-12-02, 부제 대신) */}
        <span className="mt-5 block h-px origin-left bg-x-line [animation:x-grow-x_.9s_var(--ease-x)_.75s_both]" aria-hidden="true" />
      </div>

      <p className={SIDE_LABEL} style={css({ '--k': k++ })}>
        HOME
      </p>
      <nav className="grid gap-1">
        <div className={cx(SIDE_ITEM, 'justify-between pr-2 pl-[18px]', overviewOn ? SIDE_ON : SIDE_OFF)} style={css({ '--k': k++ })}>
          <Link href="/admin1" className="flex h-full flex-1 items-center gap-[13px] text-left" onClick={onNavigate}>
            <Icon name="box" size={19} />
            개요
          </Link>
          <button
            type="button"
            className={cx('grid size-9 place-items-center rounded-full [transition:transform_.45s_var(--ease-x-spring),background_.2s] hover:bg-[rgba(127,127,127,.18)]', open && '[transform:rotate(180deg)]')}
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label="개요 화면 펼치기"
          >
            <Icon name="chevronDown" size={18} />
          </button>
        </div>
        {/* 접고 펼치기: 높이(grid-rows 0fr↔1fr)가 부드럽게 늘고 줄며, 항목은 펼칠 때 왼쪽에서 차례로 · 접을 때 함께 사라짐(2026-12-02) */}
        <div
          className={cx('grid [transition:grid-template-rows_.45s_var(--ease-x),opacity_.35s_var(--ease-x)]', open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}
          inert={!open}
        >
          <ul
            className={cx(
              'ml-[30px] grid min-h-0 gap-0.5 overflow-hidden border-l-[1.5px] border-x-line pl-3.5',
              booting && 'animate-x-fade-in [animation-delay:calc(.6s+var(--k)*.06s)]',
            )}
            style={css({ '--k': k })}
          >
            {TABS.map((t, j) => (
              // 첫 진입: 다른 사이드바 메뉴와 같은 움직임(왼쪽에서 미끄러져 · .6s + 순서×.06s)으로 '개요' 다음 차례에.
              // 그 뒤 접고 펼칠 때는 transition — 펼칠 때만 차례로(j×40ms), 접을 때는 한꺼번에
              <li
                key={t.href}
                className={cx(
                  'first:mt-0.5 last:mb-1.5',
                  booting
                    ? 'animate-x-slide-right [animation-delay:calc(.6s+var(--k)*.06s)]'
                    : cx('[transition:transform_.4s_var(--ease-x),opacity_.3s_var(--ease-x)]', open ? 'opacity-100 [transform:none] [transition-delay:calc(60ms+var(--j)*40ms)]' : 'opacity-0 [transform:translateX(-14px)]'),
                )}
                style={css({ '--j': j, '--k': k++ })}
              >
                <Link
                  href={t.href}
                  className={cx(
                    'flex h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-sm hover:bg-x-soft hover:text-x-ink',
                    isOn(pathname, t.href) ? 'font-medium text-x-blue' : 'text-x-muted',
                  )}
                  onClick={onNavigate}
                >
                  <i className="size-1.5 rounded-full bg-current opacity-60" />
                  {t.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {HOME_LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={cx(SIDE_ITEM, isOn(pathname, l.href) ? SIDE_ON : SIDE_OFF)} style={css({ '--k': k++ })} onClick={onNavigate}>
            <Icon name={l.icon} size={19} />
            {l.label}
          </Link>
        ))}
      </nav>

    </aside>
  );
}

/* ───────── Main: 화면마다 다시 내려앉음 · 3초 뒤 settled ───────── */
function Main({ booting, children }: { booting: boolean; children: ReactNode }) {
  // 레퍼런스는 화면을 옮기면 처음부터 settled(빠른 등장)였지만, 스노위는 옮길 때마다 카드가 차례로 내려앉는 연출을 끝까지 —
  // 첫 진입·이동 모두 3초 뒤 settled(그 뒤 새로 생기는 것만 빠르게). 첫 진입만 패널 등장 + --base 560ms.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 3000);
    return () => clearTimeout(t);
  }, []);
  return (
    <main
      className={cx(
        '@container/main min-w-0 rounded-[22px] bg-x-panel px-5 pt-4 pb-[18px] [grid-area:main] compact:px-5 compact:pt-5 compact:pb-6 max-[720px]:px-3.5 max-[720px]:pt-[18px] max-[720px]:pb-[22px]',
        // 한 화면 맞춤: 본문만 안에서 스크롤, 대시보드는 남은 높이를 나눠 가짐
        'fit:min-h-0 fit:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden fit:has-[>[data-dash]]:flex fit:has-[>[data-dash]]:flex-col',
        settled && 'settled',
        booting && 'animate-x-panel-in',
      )}
      style={css({ '--base': booting ? '560ms' : '0ms' })}
    >
      {children}
    </main>
  );
}

export function AppShell({ email, notices, children }: { email: string; notices: Notice[]; children: ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [booting, setBooting] = useState(true);
  const [prefs, setPrefsState] = useState<Prefs>({ density: 'default', reduced: false });

  // 서버가 그린 화면은 스크립트가 붙기 전까지 움직임을 멈춰 둔다(admin1.css data-x-live) —
  // 붙는 동안 바쁜 메인 스레드에 등장 앞부분이 먹혀 빨라 보이던 것. 레퍼런스(SPA)처럼 그림이 준비된 뒤 처음부터 재생
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.xLive = '1';
    return () => {
      delete root.dataset.xLive;
    };
  }, []);

  // 첫 진입: 3.2초 동안 긴 등장(레퍼런스 store.jsx)
  useEffect(() => {
    const t = setTimeout(() => setBooting(false), 3200);
    return () => clearTimeout(t);
  }, []);

  // 화면 설정(밀도·움직임 줄이기) — 이 브라우저에만 기억
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Partial<Prefs>;
      // 서버 렌더에는 브라우저 저장소가 없어 첫 그림 뒤에 맞춘다(초기값으로 읽으면 하이드레이션 불일치)
      // 보기 바꾸기(밀도)는 대시보드 머리와 함께 뺐다(2026-12-02) — 예전에 저장한 촘촘·집중 보기가 남아 있어도 기본 보기로
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPrefsState((p) => ({ ...p, ...saved, density: 'default' }));
    } catch {
      /* 저장소를 못 쓰면 기본값 */
    }
  }, []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.density = prefs.density;
    root.dataset.motion = prefs.reduced ? 'reduced' : 'full';
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* 무시 */
    }
  }, [prefs]);
  const setPrefs = (p: Partial<Prefs>) => setPrefsState((cur) => ({ ...cur, ...p }));

  return (
    <AppCtx.Provider value={{ booting, prefs, setPrefs }}>
      <div
        data-x-shell
        className={cx(
          'mx-auto my-3.5 grid min-h-[calc(100vh-28px)] w-[min(1440px,calc(100%-80px))] grid-cols-[252px_minmax(0,1fr)] grid-rows-[auto_1fr] gap-x-6 gap-y-3.5 rounded-x-xl bg-x-frame pt-3.5 pr-[22px] pb-4 pl-[26px] animate-x-shell-in [grid-template-areas:"brand_top"_"side_main"]',
          'max-[1280px]:grid-cols-[224px_minmax(0,1fr)] max-[1280px]:gap-x-5',
          'max-[1020px]:grid-cols-[auto_minmax(0,1fr)] max-[1020px]:[grid-template-areas:"brand_top"_"main_main"]',
          'max-[720px]:m-0 max-[720px]:min-h-screen max-[720px]:w-full max-[720px]:gap-y-3.5 max-[720px]:rounded-none max-[720px]:px-3 max-[720px]:pt-3.5 max-[720px]:pb-5',
          // 한 화면 맞춤: 틀을 화면 높이에 고정
          'fit:mb-0 fit:h-[calc(100dvh-28px)] fit:min-h-0 fit:grid-rows-[auto_minmax(0,1fr)]',
        )}
      >
        <Brand />
        <TopBar onMenu={() => setDrawer(true)} email={email} notices={notices} />
        <Sidebar onNavigate={() => setDrawer(false)} drawer={drawer} />
        {drawer && <div className="fixed inset-0 z-[85] hidden bg-[rgba(14,14,18,.3)] [animation:x-fade-in_.3s_both] max-[1020px]:block" onClick={() => setDrawer(false)} />}
        <Main key={pathname} booting={booting}>
          {children}
        </Main>
      </div>
      <DialogHost />
    </AppCtx.Provider>
  );
}
