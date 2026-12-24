-- Disposable isolated project only; not a production migration.
begin;
create table public.kevixo_pilot_cohort(
 singleton boolean primary key default true check(singleton),
 starts_at timestamptz not null,
 started_by uuid not null,
 paused boolean not null default false
);
create table public.kevixo_pilot_seats(
 user_id uuid primary key,
 granted_by uuid not null,
 granted_at timestamptz not null,
 consent_at timestamptz,
 revoked_at timestamptz,
 revoked_by uuid
);
create table public.kevixo_pilot_attempts(
 request_id uuid primary key,
 user_id uuid not null references public.kevixo_pilot_seats(user_id),
 week integer not null check(week in (1,2)),
 started_at timestamptz not null,
 closed_at timestamptz,
 state text not null default 'pending' check(state in ('pending','delivered','released','discarded')),
 tokens integer check(tokens between 0 and 8000)
);
create unique index kevixo_pilot_one_delivered on public.kevixo_pilot_attempts(user_id,week) where state='delivered';
create table public.kevixo_pilot_feedback(
 request_id uuid primary key references public.kevixo_pilot_attempts(request_id),
 usefulness integer not null check(usefulness between 1 and 5),
 willingness text not null check(willingness in ('yes','no','unsure')),
 issue text not null check(issue in ('none','accuracy','strategy','clarity','delay')),
 submitted_at timestamptz not null
);
alter table public.kevixo_pilot_cohort enable row level security;
alter table public.kevixo_pilot_seats enable row level security;
alter table public.kevixo_pilot_attempts enable row level security;
alter table public.kevixo_pilot_feedback enable row level security;
revoke all on public.kevixo_pilot_cohort,public.kevixo_pilot_seats,public.kevixo_pilot_attempts,public.kevixo_pilot_feedback from public,anon,authenticated,service_role;

create function public.kevixo_pilot(p_action text,p_actor uuid,p jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 t timestamptz; cohort public.kevixo_pilot_cohort%rowtype; seat public.kevixo_pilot_seats%rowtype;
 job public.kevixo_pilot_attempts%rowtype; w integer; boundary timestamptz; v_state text;
 target uuid; req uuid; use_tokens integer; note_rating integer; changed integer; is_operator boolean;
begin
 if p_actor is null then return jsonb_build_object('code','forbidden'); end if;
 perform pg_advisory_xact_lock(119278056,6205);
 t:=clock_timestamp();
 select * into cohort from public.kevixo_pilot_cohort where singleton;
 is_operator:=exists(select from public.profiles where id=p_actor and role='admin' and status='active');
 if p_action in ('start','invite','revoke','pause','stats') then
   if not is_operator then return jsonb_build_object('code','forbidden'); end if;
   if p_action='start' then
     if cohort.starts_at is not null then return jsonb_build_object('code','already_started'); end if;
     insert into public.kevixo_pilot_cohort(starts_at,started_by) values(t,p_actor);
     return jsonb_build_object('code','ok','startsAt',t,'endsAt',t+interval '336 hours');
   end if;
   if p_action='stats' then
     return jsonb_build_object('code','ok','startsAt',cohort.starts_at,'endsAt',cohort.starts_at+interval '336 hours','paused',cohort.paused,
       'invited',(select count(*) from public.kevixo_pilot_seats),
       'active',(select count(*) from public.kevixo_pilot_seats s join public.profiles u on u.id=s.user_id where s.revoked_at is null and u.status='active' and not cohort.paused and t<cohort.starts_at+interval '336 hours'),
       'consented',(select count(*) from public.kevixo_pilot_seats where consent_at is not null),
       'participants',(select count(distinct user_id) from public.kevixo_pilot_attempts),
       'attempts',(select count(*) from public.kevixo_pilot_attempts),
       'success',(select count(*) from public.kevixo_pilot_attempts a where a.state='delivered'),
       'failed',(select count(*) from public.kevixo_pilot_attempts a where a.state in ('released','discarded') or (a.state='pending' and a.started_at<=t-interval '60 seconds')),
       'pending',(select count(*) from public.kevixo_pilot_attempts a where a.state='pending' and a.started_at>t-interval '60 seconds'),
       'measuredAttempts',(select count(tokens) from public.kevixo_pilot_attempts),
       'tokens',(select coalesce(sum(tokens),0) from public.kevixo_pilot_attempts),
       'feedback',(select count(*) from public.kevixo_pilot_feedback),
       'meanUsefulness',(select round(avg(usefulness),2) from public.kevixo_pilot_feedback),
       'willingness',(select jsonb_build_object('yes',count(*) filter(where willingness='yes'),'no',count(*) filter(where willingness='no'),'unsure',count(*) filter(where willingness='unsure')) from public.kevixo_pilot_feedback),
       'issues',(select coalesce(jsonb_object_agg(issue,n),'{}'::jsonb) from (select issue,count(*) n from public.kevixo_pilot_feedback group by issue) g),
       'seats',(select coalesce(jsonb_agg(jsonb_build_object('userId',user_id,'revokedAt',revoked_at,'consented',consent_at is not null) order by granted_at),'[]'::jsonb) from public.kevixo_pilot_seats));
   end if;
   if cohort.starts_at is null then return jsonb_build_object('code','not_started'); end if;
   if p_action='pause' then
     update public.kevixo_pilot_cohort set paused=true where singleton;
     return jsonb_build_object('code','ok');
   end if;
   target:=nullif(p->>'target','')::uuid;
   if p_action='revoke' then
     update public.kevixo_pilot_seats set revoked_at=t,revoked_by=p_actor where user_id=target and revoked_at is null;
     get diagnostics changed=row_count;
     return jsonb_build_object('code',case when changed=1 then 'ok' else 'not_found' end);
   end if;
   if t>=cohort.starts_at+interval '336 hours' then return jsonb_build_object('code','expired'); end if;
   if cohort.paused then return jsonb_build_object('code','paused'); end if;
   if exists(select from public.kevixo_pilot_seats where user_id=target) then return jsonb_build_object('code','already_invited'); end if;
   if not exists(select from public.profiles u join auth.users au on au.id=u.id where u.id=target and u.status='active' and au.email_confirmed_at is not null)
     then return jsonb_build_object('code','ineligible'); end if;
   if (select count(*) from public.kevixo_pilot_seats)>=20 then return jsonb_build_object('code','full'); end if;
   insert into public.kevixo_pilot_seats(user_id,granted_by,granted_at) values(target,p_actor,t);
   return jsonb_build_object('code','ok');
 end if;

 select * into seat from public.kevixo_pilot_seats where user_id=p_actor;
 if p_action in ('finish','feedback') then
    req:=nullif(p->>'request','')::uuid;
    select * into job from public.kevixo_pilot_attempts where request_id=req and user_id=p_actor;
    if not found then return jsonb_build_object('code','not_found'); end if;
 end if;
 v_state:=case
   when seat.user_id is null or not exists(select from public.profiles u join auth.users au on au.id=u.id where u.id=p_actor and u.status='active' and au.email_confirmed_at is not null) then 'not_invited'
   when seat.revoked_at is not null then 'revoked'
   when cohort.starts_at is null or t<cohort.starts_at then 'not_started'
   when t>=cohort.starts_at+interval '336 hours' then 'expired'
   when cohort.paused then 'paused'
   else 'ok' end;
 w:=case when t>=cohort.starts_at+interval '168 hours' then 2 else 1 end;
 boundary:=cohort.starts_at+make_interval(hours=>168*w);
 if p_action='finish' then
   if job.state<>'pending' then return jsonb_build_object('code','not_found'); end if;
   use_tokens:=nullif(p->>'tokens','')::integer;
   if use_tokens<0 or use_tokens>8000 then use_tokens:=null; end if;
   v_state:=case when v_state<>'ok' or job.week<>w or t>=job.started_at+interval '60 seconds' then 'discarded'
     when p->'success'='true'::jsonb then 'delivered' else 'released' end;
   update public.kevixo_pilot_attempts a set state=v_state,closed_at=t,tokens=use_tokens where a.request_id=req;
   return jsonb_build_object('code',v_state);
 end if;
 if v_state<>'ok' then return jsonb_build_object('code',v_state); end if;
 if p_action='consent' then
   if p->>'version' is distinct from 'pilot-v1' then return jsonb_build_object('code','consent_required'); end if;
   update public.kevixo_pilot_seats set consent_at=coalesce(consent_at,t) where user_id=p_actor;
   return jsonb_build_object('code','ok');
 end if;
 if p_action='feedback' then
   if job.state<>'delivered' then return jsonb_build_object('code','not_found'); end if;
   note_rating:=nullif(p->>'useful','')::integer;
   if note_rating not between 1 and 5 or note_rating is null or coalesce(p->>'willingness','') not in ('yes','no','unsure')
      or coalesce(p->>'issue','') not in ('none','accuracy','strategy','clarity','delay') then return jsonb_build_object('code','bad_request'); end if;
   insert into public.kevixo_pilot_feedback(request_id,usefulness,willingness,issue,submitted_at)
     values(req,note_rating,p->>'willingness',p->>'issue',t) on conflict do nothing;
   get diagnostics changed=row_count;
   return jsonb_build_object('code',case when changed=1 then 'ok' else 'already_sent' end);
 end if;
 if p_action not in ('get','reserve') then return jsonb_build_object('code','bad_request'); end if;
 if seat.consent_at is null then v_state:='consent_required'; end if;
 if v_state='ok' and exists(select from public.kevixo_pilot_attempts a where a.user_id=p_actor and a.week=w and a.state='delivered') then v_state:='weekly_used'; end if;
 if v_state='ok' and exists(select from public.kevixo_pilot_attempts a where a.user_id=p_actor and a.state='pending' and a.started_at>t-interval '60 seconds') then v_state:='in_progress'; end if;
 if p_action='reserve' and v_state='ok' then
    req:=nullif(p->>'request','')::uuid;
    if req is null then return jsonb_build_object('code','bad_request'); end if;
    insert into public.kevixo_pilot_attempts(request_id,user_id,week,started_at) values(req,p_actor,w,t) on conflict do nothing;
    get diagnostics changed=row_count;
    if changed<>1 then v_state:='in_progress'; end if;
 end if;
 return jsonb_build_object('code',v_state,'week',w,'nextBoundary',boundary,'endsAt',cohort.starts_at+interval '336 hours',
   'feedbackRequest',(select a.request_id from public.kevixo_pilot_attempts a where a.user_id=p_actor and a.state='delivered' and not exists(select from public.kevixo_pilot_feedback f where f.request_id=a.request_id) order by a.started_at desc limit 1));
end $$;
revoke all on function public.kevixo_pilot(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.kevixo_pilot(text,uuid,jsonb) to service_role;
commit;
