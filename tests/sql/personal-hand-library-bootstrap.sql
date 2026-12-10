\set ON_ERROR_STOP on

drop table if exists public.review_shares cascade;
drop function if exists public.enforce_review_share_ownership() cascade;
drop table if exists public.hand_reviews cascade;

create extension if not exists pgcrypto;

create table public.hand_reviews (
  id uuid primary key default gen_random_uuid(),
  review_id text unique not null,
  created_at timestamptz not null default now(),
  hand_history text not null,
  review_json jsonb not null,
  grade text,
  confidence int,
  difficulty text,
  source_page text not null default '/review',
  user_agent text,
  ai_version text not null default 'v1',
  user_id uuid null references auth.users(id) on delete set null,
  review_source text null check (review_source in ('hand_history', 'demo')),
  decision_theme text null check (decision_theme in ('river_overcalling', 'thin_river_value', 'turn_bet_sizing', 'preflop_calling')),
  is_internal boolean not null default false
);

alter table public.hand_reviews enable row level security;
create policy "Allow anonymous hand review inserts"
  on public.hand_reviews for insert to anon
  with check (
    source_page = '/review'
    and review_id <> ''
    and char_length(hand_history) > 0
    and jsonb_typeof(review_json) = 'object'
  );
grant usage on schema public to anon, authenticated, service_role;
grant insert on public.hand_reviews to anon;
grant all on public.hand_reviews to service_role;

insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'phase4a-a@example.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'phase4a-b@example.invalid')
on conflict (id) do nothing;

insert into public.hand_reviews (
  review_id, hand_history, review_json, grade, confidence, difficulty,
  user_id, review_source, decision_theme
) values (
  'historical_ai_review',
  'synthetic historical hand',
  '{"grade":"B","keyLesson":"Historical payload remains intact."}'::jsonb,
  'B', 80, 'medium',
  '11111111-1111-4111-8111-111111111111',
  'hand_history', 'river_overcalling'
);
