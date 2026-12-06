-- 0018_phone_season_limit.sql
-- (2026-12-06 운영자) 번호당 상한을 '이용 전 2건'(0017)에서 '시즌 전체 2건'으로.
-- 시즌 = 예약 이용일이 속한 11월 1일 ~ 다음 해 10월 31일(관리자 매출 '전체 기간'과 같은 11월 기준).
-- 이미 이용한 예약도 센다. 취소·환불된 예약은 세지 않음. 기존 예약은 건드리지 않고 새 예약만 막는다.
-- 값은 max_season_per_phone() 하나(앱 안내 lib/site-config.ts MAX_SEASON_PER_PHONE 와 같게).
-- 0017 의 max_upcoming_per_phone() 은 더 쓰지 않음(forward-only 라 남김).

create or replace function public.max_season_per_phone()
returns int
language sql
immutable
as $$
  select 2;
$$;

revoke all on function public.max_season_per_phone() from public, anon, authenticated;
grant execute on function public.max_season_per_phone() to service_role;

create or replace function public.reserve_booking(
  p_type        text,
  p_date        date,
  p_guest_name  text,
  p_guest_phone text,
  p_guest_count int
)
returns table (
  booking_id  uuid,
  order_id    text,
  lookup_code text,
  amount      int,
  order_name  text,
  expires_at  timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.site_settings%rowtype;
  v_pt       public.product_types%rowtype;
  v_phone    text := regexp_replace(coalesce(p_guest_phone, ''), '\D', '', 'g');
  v_name     text := btrim(coalesce(p_guest_name, ''));
  v_unit_id  uuid;
  v_price    record;
  v_order_id text;
  v_code     text;
  v_expires  timestamptz := now() + public.pending_payment_timeout();
  v_id       uuid;
  v_cname    text;
  v_season   date;
begin
  -- 1) 입력 검증
  select * into v_settings from public.site_settings limit 1;
  if v_settings.business_closed then raise exception 'BUSINESS_CLOSED'; end if;

  select * into v_pt from public.product_types pt where pt.type = p_type and pt.is_active;
  if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;

  if v_name = '' then raise exception 'NAME_REQUIRED'; end if;
  if v_phone !~ '^01[0-9]{8,9}$' then raise exception 'INVALID_PHONE'; end if;
  -- 이용 인원: 온라인 예약은 받지 않음(null). 값이 오면 기존대로 검증.
  if p_guest_count is not null and p_guest_count < 1 then raise exception 'INVALID_GUEST_COUNT'; end if;
  if p_guest_count is not null and p_guest_count > v_pt.max_capacity then raise exception 'OVER_CAPACITY'; end if;

  -- 2) 날짜 검증 (1개월·16시 마감은 서버 라우트에서; 여기선 과거일 방어)
  if p_date is null or p_date < public.kst_today() then raise exception 'OUT_OF_WINDOW'; end if;
  if (v_settings.season_from is not null and p_date < v_settings.season_from)
     or (v_settings.season_to is not null and p_date > v_settings.season_to) then
    raise exception 'OUT_OF_SEASON';
  end if;
  if exists (select 1 from public.closed_dates cd where cd.date = p_date) then raise exception 'DATE_CLOSED'; end if;
  if exists (select 1 from public.locked_dates ld where ld.date = p_date) then raise exception 'DATE_LOCKED'; end if;

  -- 3) 직렬화: 휴대폰(0017) → 휴대폰·날짜 → 유형·날짜 (항상 이 순서)
  --    휴대폰 잠금: 같은 번호로 다른 날짜를 동시에 잡아 건수 상한을 넘지 못하게
  perform pg_advisory_xact_lock(hashtextextended('snowy:p:' || v_phone, 0));
  perform public.lock_phone_date(v_phone, p_date);
  perform public.lock_type_date(p_type, p_date);

  -- 4) 지연 회수: 이 유형·날짜의 만료 pending
  perform public.expire_stale_pending(p_type, p_date);

  -- 5) 같은 번호·같은 날짜의 '결제 대기'는 재시도로 보고 대체(결제창 닫고 다시 시도한 경우).
  --    이전 건이 뒤늦게 승인되면 confirm 단계에서 BOOKING_NOT_PENDING → 앱이 토스 보상 취소.
  update public.bookings b
     set status = 'cancelled'
   where b.source = 'online'
     and b.guest_phone = v_phone
     and b.date = p_date
     and b.status = 'pending_payment';

  -- 6) 이미 확정된 같은 번호·같은 날짜 예약 → 1인 1일 1동
  if exists (
    select 1 from public.bookings b
    where b.source = 'online' and b.guest_phone = v_phone and b.date = p_date
      and public.is_active_status(b.status)
  ) then
    raise exception 'DUPLICATE_PHONE_DATE';
  end if;

  -- 6-1) 번호당 시즌 예약 상한(0018) — 이 날짜가 속한 시즌(11월 1일 ~ 다음 해 10월 31일)의
  --      확정·입실·퇴실 + 아직 유효한 결제 대기. 취소·환불·만료·취소 처리 중은 세지 않음
  v_season := make_date(extract(year from p_date)::int - (case when extract(month from p_date) >= 11 then 0 else 1 end), 11, 1);
  if (
    select count(*) from public.bookings b
    where b.source = 'online' and b.guest_phone = v_phone
      and b.date >= v_season and b.date < (v_season + interval '1 year')::date
      and (b.status in ('confirmed', 'checked_in', 'checked_out') or (b.status = 'pending_payment' and b.expires_at > now()))
  ) >= public.max_season_per_phone() then
    raise exception 'PHONE_LIMIT';
  end if;

  -- 7) 빈 유닛 가배정
  v_unit_id := public.pick_free_unit(p_type, p_date);
  if v_unit_id is null then raise exception 'SOLD_OUT'; end if;

  -- 8) 금액 (DB 권위)
  select * into v_price from public.price_for(p_type, p_date);

  -- 9) 식별자: 토스 orderId(긴 값) + 고객용 4자리
  v_order_id := 'SNW-' || to_char(p_date, 'YYYYMMDD') || '-'
                || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  -- 같은 번호의 과거 예약 전체와도 겹치지 않게(조회 시 모호함 방지). 휴대폰 잠금 보유 중.
  for i in 1..50 loop
    v_code := lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (
      select 1 from public.bookings b where b.guest_phone = v_phone and b.lookup_code = v_code
    );
    v_code := null;
  end loop;
  if v_code is null then raise exception 'LOOKUP_CODE_EXHAUSTED'; end if;

  -- 10) 삽입 (제약이 최종 방어선)
  begin
    insert into public.bookings (
      order_id, lookup_code, source, type, unit_id, date,
      guest_name, guest_phone, guest_count, amount, price_snapshot, status, expires_at
    ) values (
      v_order_id, v_code, 'online', p_type, v_unit_id, p_date,
      v_name, v_phone, p_guest_count, v_price.unit_price,
      jsonb_build_object(
        'unit_price',   v_price.unit_price,
        'rate_kind',    v_price.rate_kind,
        'type_name',    v_pt.name,
        'max_capacity', v_pt.max_capacity,
        'base_amount',  v_price.unit_price,
        'extras',       '[]'::jsonb
      ),
      'pending_payment', v_expires
    )
    returning id into v_id;
  exception
    when unique_violation or exclusion_violation then
      get stacked diagnostics v_cname = constraint_name;
      if v_cname = 'bookings_phone_date_active_uq' then
        raise exception 'DUPLICATE_PHONE_DATE';
      end if;
      raise exception 'SOLD_OUT';  -- bookings_unit_date_active (정상 경로에선 발생하지 않음)
  end;

  booking_id  := v_id;
  order_id    := v_order_id;
  lookup_code := v_code;
  amount      := v_price.unit_price;
  order_name  := '스노위 ' || v_pt.name || ' ' || to_char(p_date, 'MM/DD');
  expires_at  := v_expires;
  return next;
end;
$$;
