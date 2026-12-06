/**
 * 사이트 표시용 고정 정보. [미정] 항목은 null — 운영자 확인 후 채운다(CLAUDE.md §14).
 */

// '스노위랜드'는 리조트 시설 이름이라 우리 브랜드로 쓰지 않는다(CLAUDE.md §16)
export const SITE_NAME = '스노위 카바나·카라반';
/**
 * 고객 알림톡이 실제로 나가는지. false 면 손님 화면은 '알림톡으로 보내 드림' 대신 '예약 완료 화면을 캡처해 두세요'로 안내한다.
 * (2026-12-06) 카카오 템플릿 승인 + Vercel 설정 + 운영 발송 확인 → true.
 * 솔라피 키는 '알림톡 발송' 권한만 + 허용 IP 0.0.0.0/0 이어야 한다(문자 권한이 있으면 고정 IP 를 요구해 Vercel 에서 거부됨).
 */
export const ALIMTALK_LIVE = true;

/** 알림톡 템플릿 머리말과 같은 이름(템플릿 문구는 lib/notifications/messages.ts) */
export const SMS_BRAND = '스노위 카바나·카라반';

/** 이용 시간(당일 이용, 부 구분 없음). */
export const USAGE_START = '10:00';
export const USAGE_END = '17:00';
export const USAGE_TIME = `${USAGE_START}~${USAGE_END}`;
/** 화면 언어에 맞는 이용 시간 표기 — 영어는 물결 대신 줄표 */
export function usageTime(locale: 'ko' | 'en'): string {
  return locale === 'en' ? `${USAGE_START}\u2060–\u2060${USAGE_END}` : USAGE_TIME;
}

/** 고객 문의 전화(2026-11-27 운영자 확정). 사업자 정보·취소환불정책·고객 문자에 표시 */
export const CONTACT_PHONE: string | null = '010-7651-5572';

/** 사이트 주소(문자 내 조회 링크용) [미정 — 도메인]. 미설정이면 링크 생략. */
export function siteUrl(): string | null {
  return process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') || null;
}

/** 오시는 길(/location) 공개 여부 — false 면 링크를 숨기고 주소로 들어와도 404. 2026-11-24 켬(링크는 마지막 장 Visit 묶음에만, nav 에는 없음) */
export const LOCATION_ENABLED = true;

/** 위치 — 비발디파크(스노위랜드) 도로명 주소. 소노호텔앤리조트 공식 오시는 길 기준 */
export const PLACE_NAME = '홍천 비발디파크 스노위랜드';
export const ADDRESS = '강원특별자치도 홍천군 서면 한치골길 262';
/** 영어 보기 — 도로명 주소 영문 표기 */
export const PLACE_NAME_EN = 'Vivaldi Park Snowyland, Hongcheon';
export const ADDRESS_EN = '262 Hanchigol-gil, Seo-myeon, Hongcheon-gun, Gangwon State, Korea';
const MAP_QUERY = encodeURIComponent('비발디파크 스노위랜드');
export const MAP_LINKS = [
  { label: '네이버 지도', labelEn: 'Naver Map', href: `https://map.naver.com/p/search/${MAP_QUERY}` },
  { label: '카카오맵', labelEn: 'KakaoMap', href: `https://map.kakao.com/?q=${MAP_QUERY}` },
] as const;

/** 사업자 정보(전자상거래법 제10조 — 결제 사이트 필수 표시). 푸터에 항상 펼쳐 보임(토스·카드사 심사: 접기 형태는 반송 위험, 전화번호 필수) */
export const COMPANY_NAME = '주식회사 에이비씨웍스글로벌';
const BUSINESS_EMAIL = 'campingclub2020@naver.com';
export const BUSINESS_INFO = [
  '대표 황혜진',
  '사업자등록번호 442-87-01602',
  '통신판매업신고 제2021-서울강서-1055호',
  '서울특별시 강서구 마곡중앙로 171, 5층 513호 씨(마곡동)',
  ...(CONTACT_PHONE ? [`문의 ${CONTACT_PHONE}`] : []),
  BUSINESS_EMAIL,
].join(' · ');
/** 영어 보기 — 회사·대표 이름과 등록번호는 공식 표기(한국어) 그대로, 항목 이름과 주소만 영문 */
export const BUSINESS_INFO_EN = [
  'CEO 황혜진',
  'Business Registration No. 442-87-01602',
  'Mail-Order Sales Registration No. 제2021-서울강서-1055호',
  'Room 513-C, 5F, 171 Magokjungang-ro, Gangseo-gu, Seoul, Korea',
  ...(CONTACT_PHONE ? [`Contact ${CONTACT_PHONE}`] : []),
  BUSINESS_EMAIL,
].join(' · ');

/** 손님 화면 안내 문구 묶음(한/영). 문자·관리자는 아래 한국어 상수를 그대로 쓴다 */
export function notices(locale: 'ko' | 'en') {
  if (locale === 'en') {
    return {
      onePerDay: `Each mobile number can book one unit per day, up to ${MAX_SEASON_PER_PHONE} bookings per season. Bookings cannot be transferred to anyone else, and must be used by the person who booked.`,
      ticket: 'Snowyland admission tickets are not included.',
      parking: 'Please use the Vivaldi Park resort parking lots.',
      refundSummary: 'Full refund up to 2 days before · 50% the day before · no refund on the day of use',
    };
  }
  return { onePerDay: ONE_PER_DAY_NOTICE, ticket: TICKET_NOTICE, parking: PARKING_NOTICE, refundSummary: REFUND_SUMMARY };
}

/** 한 휴대폰번호의 시즌(11월~다음 해 10월) 예약 수 상한(2026-12-06 되팔이 방지) — DB max_season_per_phone()(0018)과 같게 */
export const MAX_SEASON_PER_PHONE = 2;
export const ONE_PER_DAY_NOTICE = `1인(휴대폰번호 기준) 1일 1동, 시즌 중 최대 ${MAX_SEASON_PER_PHONE}건까지 예약할 수 있습니다. 예약은 다른 사람에게 양도할 수 없으며, 예약자 본인이 직접 이용하셔야 합니다.`;
export const TICKET_NOTICE = '스노위랜드 입장권은 포함되어 있지 않습니다.';
export const PARKING_NOTICE = '주차는 비발디파크 리조트 주차장을 이용해 주세요.';
export const REFUND_SUMMARY = '이용 2일 전까지 100% · 1일 전 50% · 당일 환불 불가';
