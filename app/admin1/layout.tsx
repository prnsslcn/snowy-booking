import type { Metadata, Viewport } from 'next';
import { Outfit } from 'next/font/google';

import './admin1.css';

// true 면 새로고침할 때마다 첫 진입 연출(연출 다듬을 때 확인용). 평소엔 false = 로그인 성공 뒤 첫 진입 한 번만
const INTRO_EVERY_LOAD = false;

const INTRO_SCRIPT = `try{var k='snowy-admin1:intro';if(${INTRO_EVERY_LOAD}||localStorage.getItem(k)){localStorage.removeItem(k);var p=JSON.parse(localStorage.getItem('snowy-admin1:prefs')||'{}');if(!p.reduced&&!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.dataset.xIntro='1'}}catch(e){}`;

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Admin' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#ffffff' };

/**
 * 관리자 리뉴얼 시안(/admin1, 2026-12-01~) — Dashboard v21 UI 구조 + 스노위 남색.
 * 기존 /admin 과 같은 데이터·서버 액션을 쓰고 화면만 다르다. 확정되면 /admin 을 대체한다.
 */
export default function Admin1RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${outfit.variable} antialiased`} suppressHydrationWarning>
      <head>
        {/* 로그인 뒤 첫 진입이면 첫 그림부터 연출 화면(AppShell Intro) — 표시는 바로 지워 새로고침에는 다시 안 나옴. 움직임 줄이기면 건너뜀 */}
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css" />
      </head>
      {/* 레퍼런스 base.css body — 글꼴(영문·숫자 Outfit, 한글 Pretendard — 2026-12-02 Inter 에서 교체)·크기·바탕. fit(데스크톱 한 화면)에서는 틀 위 여백이 body 밖으로 새지 않게 flow-root */}
      <body className="min-h-screen overflow-x-clip bg-x-page font-[family-name:var(--font-outfit),'Pretendard_Variable',Pretendard,-apple-system,BlinkMacSystemFont,sans-serif] text-[14px] leading-[1.45] text-x-ink antialiased fit:flow-root">
        {children}
      </body>
    </html>
  );
}
