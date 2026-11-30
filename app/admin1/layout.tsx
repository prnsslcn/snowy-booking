import type { Metadata, Viewport } from 'next';
import { Inter, Outfit } from 'next/font/google';

import './admin1.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Admin' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#e4eaf1' };

/**
 * 관리자 리뉴얼 시안(/admin1, 2026-12-01~) — Dashboard v21 UI 구조 + 스노위 남색.
 * 기존 /admin 과 같은 데이터·서버 액션을 쓰고 화면만 다르다. 확정되면 /admin 을 대체한다.
 */
export default function Admin1RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${inter.variable} ${outfit.variable} antialiased`}>
      <head>
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css" />
      </head>
      {/* 레퍼런스 base.css body — 글꼴·크기·바탕. fit(데스크톱 한 화면)에서는 틀 위 여백이 body 밖으로 새지 않게 flow-root */}
      <body className="min-h-screen overflow-x-clip bg-x-page font-[family-name:var(--font-inter),'Pretendard_Variable',Pretendard,-apple-system,BlinkMacSystemFont,sans-serif] text-[14px] leading-[1.45] text-x-ink antialiased [font-feature-settings:'cv11','ss01'] fit:flow-root">
        {children}
      </body>
    </html>
  );
}
