-- Isolated PostgreSQL only; expects 022 and Supabase roles.
begin;
do $$
declare
  a text := repeat('a', 64);
  b text := repeat('b', 64);
  c text := repeat('c', 64);
  d text := repeat('d', 64);
  e text := repeat('e', 64);
  one uuid := '00000000-0000-4000-8000-000000000001';
  two uuid := '00000000-0000-4000-8000-000000000002';
  three uuid := '00000000-0000-4000-8000-000000000003';
  four uuid := '00000000-0000-4000-8000-000000000004';
  five uuid := '00000000-0000-4000-8000-000000000005';
  six uuid := '00000000-0000-4000-8000-000000000006';
  day_utc timestamptz := date_trunc('day', clock_timestamp() at time zone 'UTC') at time zone 'UTC';
  month_utc timestamptz := date_trunc('month', clock_timestamp() at time zone 'UTC') at time zone 'UTC';
begin
  if has_function_privilege('anon', 'public.kevixo_ai_budget_reserve(uuid,text,text,bigint,bigint,bigint)', 'execute')
     or has_function_privilege('authenticated', 'public.kevixo_ai_budget_finish(uuid,bigint)', 'execute')
     or has_table_privilege('authenticated', 'public.kevixo_ai_spend_reservations', 'select') then
    raise exception 'Client roles must not access budget internals';
  end if;
  if public.kevixo_ai_budget_ready(10, 100, 500)
     or public.kevixo_ai_budget_reserve(one, a, 'review', 10, 100, 500) then
    raise exception 'Unapproved database must be closed';
  end if;
  update public.kevixo_ai_spend_control set enabled = true where singleton;
  if not public.kevixo_ai_budget_ready(10, 100, 500)
     or not public.kevixo_ai_budget_reserve(one, a, 'review', 40, 100, 500) then
    raise exception 'Expected admission with approved pilot settings';
  end if;
  if public.kevixo_ai_budget_reserve(two, a, 'follow_up', 1, 100, 500)
     or public.kevixo_ai_budget_reserve(two, b, 'review', 61, 100, 500)
     or public.kevixo_ai_budget_ready(61, 100, 500) then
    raise exception 'Subject concurrency and daily reservation cap are not enforced';
  end if;
  -- An expired in-flight lease releases concurrency, not unknown spend.
  update public.kevixo_ai_spend_reservations
    set active_until = clock_timestamp() - interval '1 second'
    where reservation_id = one;
  if public.kevixo_ai_budget_reserve(two, b, 'review', 61, 100, 500)
     or not public.kevixo_ai_budget_finish(one, 10)
     or public.kevixo_ai_budget_finish(one, 0)
     or not public.kevixo_ai_budget_reserve(two, b, 'review', 90, 100, 500) then
    raise exception 'Unknown usage must be held and settled only once';
  end if;
  if not public.kevixo_ai_budget_reserve(three, a, 'review', 50, 500, 500)
     or not public.kevixo_ai_budget_reserve(four, c, 'review', 50, 500, 500)
     or not public.kevixo_ai_budget_reserve(five, d, 'review', 50, 500, 500)
     or public.kevixo_ai_budget_reserve(six, e, 'review', 1, 500, 500) then
    raise exception 'Global capacity must be four active requests';
  end if;
  if not public.kevixo_ai_budget_finish(two, 90)
     or public.kevixo_ai_budget_reserve(six, e, 'review', 251, 500, 500) then
    raise exception 'Approved monthly reservation limit must also hold';
  end if;
  if day_utc > month_utc then
    -- Prior UTC day counts for the month but not today's daily allowance.
    insert into public.kevixo_ai_spend_reservations
      (reservation_id, subject_hash, request_kind, reserved_at, active_until, reserved_micros, measured_micros, settled_at)
      values ('00000000-0000-4000-8000-000000000009', e, 'review', day_utc - interval '1 hour',
        day_utc - interval '1 hour', 240, 240, day_utc - interval '1 hour');
    if not public.kevixo_ai_budget_ready(11, 500, 600)
       or public.kevixo_ai_budget_ready(11, 500, 500)
       or public.kevixo_ai_budget_reserve(six, e, 'review', 11, 500, 500) then
      raise exception 'Previous-day spend must affect month but not day';
    end if;
  end if;
  if public.kevixo_ai_budget_finish(three, 55)
     or public.kevixo_ai_budget_ready(1, 500, 500)
     or public.kevixo_ai_budget_reserve(six, e, 'review', 1, 500, 500) then
    raise exception 'Overspend must record usage and trip database kill switch';
  end if;
end $$;
rollback;
