-- RESEARCH ONLY: install only in disposable test database. Never run on production.
begin;
create table public.kevixo_research_ai_attempts (
  request_id uuid primary key,
  subject text not null check (subject ~ '^[0-9a-f]{64}$'),
  reserved_tokens integer not null check (reserved_tokens between 1 and 6200),
  started_at timestamptz not null,
  finished_at timestamptz,
  outcome text check (outcome in ('ok','invalid','rate_limited','provider_failure'))
);
create index research_ai_recent on public.kevixo_research_ai_attempts(started_at);
create index research_ai_subject_recent on public.kevixo_research_ai_attempts(subject,started_at);
create table public.kevixo_research_ai_circuit (
  singleton boolean primary key default true check (singleton),
  failures integer not null default 0,
  blocked_until timestamptz
);
insert into public.kevixo_research_ai_circuit(singleton) values(true);
alter table public.kevixo_research_ai_attempts enable row level security;
alter table public.kevixo_research_ai_circuit enable row level security;
revoke all on public.kevixo_research_ai_attempts,public.kevixo_research_ai_circuit from public,anon,authenticated,service_role;

create function public.kevixo_research_ai_admit(p_request uuid,p_subject text,p_tokens integer)
returns boolean language plpgsql security definer set search_path = pg_catalog,public as $$
declare t timestamptz; blocked timestamptz;
begin
  if p_request is null or p_subject is null or p_subject !~ '^[0-9a-f]{64}$'
     or p_tokens is null or p_tokens<1 or p_tokens>6200 then return false; end if;
  perform pg_advisory_xact_lock(119278056,6200);
  t:=clock_timestamp();
  select blocked_until into blocked from public.kevixo_research_ai_circuit where singleton;
  if not found or blocked>t then return false; end if;
  if exists(select from public.kevixo_research_ai_attempts where request_id=p_request) then return false; end if;
  if (select count(*) from public.kevixo_research_ai_attempts where started_at>t-interval '24 hours')>=80
    or (select coalesce(sum(reserved_tokens),0) from public.kevixo_research_ai_attempts where started_at>t-interval '24 hours')+p_tokens>160000
    or (select count(*) from public.kevixo_research_ai_attempts where started_at>t-interval '1 minute')>=8
    or (select coalesce(sum(reserved_tokens),0) from public.kevixo_research_ai_attempts where started_at>t-interval '1 minute')+p_tokens>6400
    or (select count(*) from public.kevixo_research_ai_attempts where subject=p_subject and started_at>t-interval '24 hours')>=4
    or (select count(*) from public.kevixo_research_ai_attempts where finished_at is null and started_at>t-interval '30 seconds')>=2
    or exists(select from public.kevixo_research_ai_attempts where subject=p_subject and finished_at is null and started_at>t-interval '30 seconds')
  then return false; end if;
  insert into public.kevixo_research_ai_attempts(request_id,subject,reserved_tokens,started_at) values(p_request,p_subject,p_tokens,t);
  return true;
end $$;

create function public.kevixo_research_ai_finish(p_request uuid,p_outcome text,p_retry_seconds integer)
returns boolean language plpgsql security definer set search_path = pg_catalog,public as $$
declare t timestamptz; next_block timestamptz;
begin
  if p_outcome is null or p_outcome not in ('ok','invalid','rate_limited','provider_failure') then return false; end if;
  perform pg_advisory_xact_lock(119278056,6200);
  t:=clock_timestamp();
  update public.kevixo_research_ai_attempts set finished_at=t,outcome=p_outcome where request_id=p_request and finished_at is null;
  if not found then return false; end if;
  if p_outcome='rate_limited' then
    next_block := t + make_interval(secs=>least(86400,greatest(60,coalesce(p_retry_seconds,900))));
    update public.kevixo_research_ai_circuit set blocked_until=greatest(blocked_until,next_block),failures=0 where singleton;
  elsif p_outcome='ok' then
    update public.kevixo_research_ai_circuit set failures=0 where singleton;
  else
    update public.kevixo_research_ai_circuit set failures=case when failures>=2 then 0 else failures+1 end,
      blocked_until=case when failures>=2 then greatest(blocked_until,t+interval '5 minutes') else blocked_until end
      where singleton;
  end if;
  return true;
end $$;
revoke all on function public.kevixo_research_ai_admit(uuid,text,integer),public.kevixo_research_ai_finish(uuid,text,integer) from public,anon,authenticated;
grant execute on function public.kevixo_research_ai_admit(uuid,text,integer),public.kevixo_research_ai_finish(uuid,text,integer) to service_role;
commit;
