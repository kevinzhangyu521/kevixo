-- No Auth trigger, so queue/notification availability never affects sign-up.
begin;
create table public.kevixo_signup_notice_settings (
  singleton boolean primary key default true check (singleton),
  enabled_from timestamptz
);
insert into public.kevixo_signup_notice_settings (enabled_from) values (null);

create table public.kevixo_signup_notice_queue (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  registered_at timestamptz not null,
  confirmed_at timestamptz not null,
  state text not null default 'pending' check (state in ('pending','sent','failed')),
  attempts smallint not null default 0,
  first_attempt_at timestamptz,
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  lease_token uuid,
  dispatch_scope text,
  last_error text,
  sent_at timestamptz
);
create index kevixo_signup_notice_due_idx on public.kevixo_signup_notice_queue (next_attempt_at)
  where state = 'pending';

alter table public.kevixo_signup_notice_settings enable row level security;
alter table public.kevixo_signup_notice_queue enable row level security;
revoke all on public.kevixo_signup_notice_settings, public.kevixo_signup_notice_queue
  from public, anon, authenticated, service_role;

create function public.claim_kevixo_signup_notices(p_scope text)
returns table (user_id uuid, lease_token uuid, email text, registered_at text, confirmed_at text)
language plpgsql security definer set search_path = ''
as $$
declare
  cutoff timestamptz;
begin
  if p_scope is null or p_scope !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid notice scope';
  end if;
  select s.enabled_from into cutoff from public.kevixo_signup_notice_settings s where s.singleton;
  if cutoff is null then return; end if;

  insert into public.kevixo_signup_notice_queue (user_id,email,registered_at,confirmed_at)
  select u.id,u.email,u.created_at,u.email_confirmed_at
  from auth.users u
  where u.created_at >= cutoff and u.email_confirmed_at is not null
    and nullif(btrim(u.email),'') is not null and not coalesce(u.is_anonymous,false) and u.deleted_at is null
    and not exists(select 1 from public.profiles p where p.id=u.id and p.is_test_account)
    and not exists(select 1 from public.kevixo_signup_notice_queue n where n.user_id=u.id)
  order by u.created_at,u.id limit 25
  on conflict on constraint kevixo_signup_notice_queue_pkey do nothing;

  -- Never retry after the provider's idempotency window, or after the
  -- sender/recipient/provider credential changes on an uncertain delivery.
  update public.kevixo_signup_notice_queue n
  set state='failed', email=null, lease_token=null, lease_until=null,
      last_error=case when n.dispatch_scope<>p_scope then 'dispatch_config_changed'
        when n.first_attempt_at <= now()-interval '20 hours' then 'retry_window_expired'
        else 'attempt_limit_reached' end
  where n.state='pending' and coalesce(n.lease_until,'-infinity') <= now()
    and (n.first_attempt_at <= now()-interval '20 hours' or n.attempts >= 5 or n.dispatch_scope<>p_scope);

  -- A queued account may have been deleted, anonymized, or marked as test since discovery.
  update public.kevixo_signup_notice_queue n set state='failed',email=null,last_error='account_not_eligible'
  where n.state='pending' and coalesce(n.lease_until,'-infinity') <= now()
    and (not exists(select 1 from auth.users u where u.id=n.user_id and u.deleted_at is null
            and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and u.email=n.email)
         or exists(select 1 from public.profiles p where p.id=n.user_id and p.is_test_account));

  return query
  with pick as (
    select n.user_id from public.kevixo_signup_notice_queue n
    where n.state='pending' and n.next_attempt_at <= now() and coalesce(n.lease_until,'-infinity') <= now()
    order by n.next_attempt_at,n.user_id limit 5 for update skip locked
  )
  update public.kevixo_signup_notice_queue n
  set attempts=n.attempts+1, first_attempt_at=coalesce(n.first_attempt_at,now()),
      lease_until=now()+interval '2 minutes', lease_token=gen_random_uuid(), dispatch_scope=p_scope
  from pick where n.user_id=pick.user_id
  returning n.user_id, n.lease_token, n.email,
    to_char(n.registered_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    to_char(n.confirmed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
end;
$$;

create function public.finish_kevixo_signup_notice(p_user uuid,p_lease uuid,p_outcome text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if p_outcome is null or p_outcome not in
    ('sent','invalid_record','provider_rejected','provider_throttled','provider_unavailable') then
    raise exception 'Invalid notice outcome';
  end if;
  update public.kevixo_signup_notice_queue n
  set state=case when p_outcome='sent' then 'sent'
    when p_outcome in ('invalid_record','provider_rejected') or n.attempts>=5 then 'failed'
    else 'pending' end,
    email=case when p_outcome in ('provider_throttled','provider_unavailable') and n.attempts<5 then n.email else null end,
    sent_at=case when p_outcome='sent' then now() else null end,
    last_error=nullif(p_outcome,'sent'),
    next_attempt_at=now()+case when p_outcome='provider_throttled' then interval '2 hours' else interval '15 minutes' end,
    lease_token=null, lease_until=null
  where n.user_id=p_user and n.state='pending' and n.lease_token=p_lease and n.lease_until>now();
  return found;
end;
$$;

revoke all on function public.claim_kevixo_signup_notices(text) from public, anon, authenticated;
revoke all on function public.finish_kevixo_signup_notice(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.claim_kevixo_signup_notices(text) to service_role;
grant execute on function public.finish_kevixo_signup_notice(uuid,uuid,text) to service_role;
commit;
