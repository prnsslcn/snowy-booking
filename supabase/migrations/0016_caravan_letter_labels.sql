-- 카라반 유닛 이름을 번호에서 알파벳으로(2026-11-30 운영자 요청): 카라반 1호~9호 → 카라반 A~J.
-- 'I'는 숫자 1 과 헷갈려 건너뛴다(A B C D E F G H J). 정렬(sort)·예약 배정은 그대로 — 이름만 바뀐다.
-- 이미 바뀌었거나 다른 이름인 유닛은 건드리지 않는다.
update public.units u
   set label = '카라반 ' || m.letter
  from (values (1, 'A'), (2, 'B'), (3, 'C'), (4, 'D'), (5, 'E'), (6, 'F'), (7, 'G'), (8, 'H'), (9, 'J')) as m(n, letter)
 where u.type = 'caravan'
   and u.label = '카라반 ' || m.n || '호';
