-- Independent Phase 5 storage. Creation does not enable AI; a DB owner must
-- explicitly enable the singleton after approval. No dependency on Phase 4A.
begin;

create table if not exists public.kevixo_ai_spend_control (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  changed_at timestamptz not null default clock_timestamp()
);
insert into public.kevixo_ai_spend_control (singleton) values (true)
on conflict (singleton) do nothing;

create table if not exists public.kevixo_ai_spend_reservations (
  reservation_id uuid primary key,
  subject_hash text not null check (subject_hash ~ '^[a-f0-9]{64}$'),
  request_kind text not null check (request_kind in ('review', 'follow_up')),
  reserved_at timestamptz not null,
  active_until timestamptz not null,
  reserved_micros bigint not null check (reserved_micros between 1 and 5000),
  measured_micros bigint check (measured_micros >= 0),
  settled_at timestamptz,
  check ((measured_micros is null) = (settled_at is null))
);
create index if not exists kevixo_ai_spend_by_time on public.kevixo_ai_spend_reservations (reserved_at);
create index if not exists kevixo_ai_spend_by_subject on public.kevixo_ai_spend_reservations (subject_hash, reserved_at desc);
create index if not exists kevixo_ai_spend_leases on public.kevixo_ai_spend_reservations (active_until)
where settled_at is null;

alter table public.kevixo_ai_spend_control enable row level security;
alter table public.kevixo_ai_spend_reservations enable row level security;
revoke all on table public.kevixo_ai_spend_control, public.kevixo_ai_spend_reservations
from public, anon, authenticated, service_role;

create or replace function public.kevixo_ai_budget_ready(
  p_required_micros bigint, p_daily_limit_micros bigint, p_monthly_limit_micros bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_day timestamptz := date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';
  v_month timestamptz := date_trunc('month', v_now at time zone 'UTC') at time zone 'UTC';
  v_day_total bigint;
  v_month_total bigint;
begin
  if p_required_micros is null or p_required_micros not between 1 and 5000
      or p_daily_limit_micros is null or p_daily_limit_micros not between 1 and 1000000
      or p_monthly_limit_micros is null or p_monthly_limit_micros not between p_daily_limit_micros and 10000000
      or not coalesce((select s.enabled from public.kevixo_ai_spend_control s where s.singleton), false) then
    return false;
  end if;
  select
    coalesce(sum(coalesce(r.measured_micros, r.reserved_micros)) filter (where r.reserved_at >= v_day), 0),
    coalesce(sum(coalesce(r.measured_micros, r.reserved_micros)), 0)
  into v_day_total, v_month_total
  from public.kevixo_ai_spend_reservations r where r.reserved_at >= v_month;
  return v_day_total + p_required_micros <= p_daily_limit_micros
    and v_month_total + p_required_micros <= p_monthly_limit_micros;
end;
$$;

create or replace function public.kevixo_ai_budget_reserve(
  p_id uuid, p_subject text, p_kind text, p_amount_micros bigint,
  p_daily_limit_micros bigint, p_monthly_limit_micros bigint
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_now timestamptz;
begin
  if p_id is null or p_subject is null or p_subject !~ '^[a-f0-9]{64}$'
      or p_kind is null or p_kind not in ('review', 'follow_up') then return false;
  end if;
  -- Shared by both admission and settlement for all app instances. Lock a
  -- singleton row so an owner's emergency disable is serialized as well.
  perform 1 from public.kevixo_ai_spend_control s where s.singleton for update;
  if not public.kevixo_ai_budget_ready(p_amount_micros, p_daily_limit_micros, p_monthly_limit_micros) then
    return false;
  end if;
  v_now := clock_timestamp();
  if (select count(*) from public.kevixo_ai_spend_reservations r
      where r.settled_at is null and r.active_until > v_now) >= 4
      or exists (select 1 from public.kevixo_ai_spend_reservations r
                where r.subject_hash = p_subject and r.settled_at is null and r.active_until > v_now)
      or (select count(*) from public.kevixo_ai_spend_reservations r
          where r.subject_hash = p_subject and r.reserved_at > v_now - interval '1 minute') >= 8 then
    return false;
  end if;
  insert into public.kevixo_ai_spend_reservations
    (reservation_id, subject_hash, request_kind, reserved_at, active_until, reserved_micros)
  values (p_id, p_subject, p_kind, v_now, v_now + interval '90 seconds', p_amount_micros)
  on conflict (reservation_id) do nothing;
  return found;
end;
$$;

create or replace function public.kevixo_ai_budget_finish(p_id uuid, p_measured_micros bigint)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_reserved bigint;
begin
  if p_id is null or p_measured_micros is null or p_measured_micros < 0 then return false; end if;
  perform 1 from public.kevixo_ai_spend_control s where s.singleton for update;
  update public.kevixo_ai_spend_reservations
  set measured_micros = p_measured_micros, settled_at = clock_timestamp()
  where reservation_id = p_id and settled_at is null
  returning reserved_micros into v_reserved;
  if not found then return false; end if;
  if p_measured_micros > v_reserved then
    -- Provider drift/overshoot: record it and stop subsequent paid requests.
    update public.kevixo_ai_spend_control set enabled = false, changed_at = clock_timestamp() where singleton;
    return false;
  end if;
  return true;
end;
$$;

revoke all on function public.kevixo_ai_budget_ready(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public.kevixo_ai_budget_reserve(uuid,text,text,bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public.kevixo_ai_budget_finish(uuid,bigint) from public, anon, authenticated;
grant execute on function public.kevixo_ai_budget_ready(bigint,bigint,bigint) to service_role;
grant execute on function public.kevixo_ai_budget_reserve(uuid,text,text,bigint,bigint,bigint) to service_role;
grant execute on function public.kevixo_ai_budget_finish(uuid,bigint) to service_role;

commit;
