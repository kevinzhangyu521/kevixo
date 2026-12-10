begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

lock table public.hand_reviews in access exclusive mode;

do $$
begin
  if exists (
    select 1
    from public.hand_reviews
    where review_json is null
       or jsonb_typeof(review_json) <> 'object'
  ) then
    raise exception 'Migration 018 precondition failed';
  end if;
end
$$;

alter table public.hand_reviews
  alter column review_json drop not null,
  add column if not exists analysis_kind text not null default 'ai_review',
  add column if not exists title text null,
  add column if not exists local_analysis_json jsonb null,
  add column if not exists save_request_id uuid null,
  add column if not exists updated_at timestamptz not null default now();

alter table public.hand_reviews
  drop constraint if exists hand_reviews_analysis_kind_check,
  add constraint hand_reviews_analysis_kind_check
    check (analysis_kind in ('ai_review', 'local_analysis')),
  drop constraint if exists hand_reviews_payload_kind_check,
  add constraint hand_reviews_payload_kind_check check (
    (
      analysis_kind = 'ai_review'
      and review_json is not null
      and jsonb_typeof(review_json) = 'object'
      and local_analysis_json is null
    )
    or
    (
      analysis_kind = 'local_analysis'
      and user_id is not null
      and save_request_id is not null
      and review_json is null
      and local_analysis_json is not null
      and jsonb_typeof(local_analysis_json) = 'object'
      and grade is null
      and confidence is null
      and difficulty is null
      and review_source is null
      and decision_theme is null
    )
  );

create unique index if not exists hand_reviews_owner_save_request_idx
  on public.hand_reviews (user_id, save_request_id)
  where user_id is not null and save_request_id is not null;

create index if not exists hand_reviews_owner_kind_created_idx
  on public.hand_reviews (user_id, analysis_kind, created_at desc)
  where user_id is not null;

alter table public.hand_reviews enable row level security;

drop policy if exists "Allow anonymous hand review inserts"
  on public.hand_reviews;

revoke all on public.hand_reviews
  from public, anon, authenticated;

grant all on public.hand_reviews to service_role;

commit;
