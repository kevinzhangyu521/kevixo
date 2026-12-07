begin;

create extension if not exists pgcrypto;

create table if not exists public.review_shares (
  id uuid primary key default gen_random_uuid(),
  review_id text not null references public.hand_reviews(review_id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  share_token text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint review_shares_token_format check (share_token ~ '^[A-Za-z0-9_-]{43}$')
);

create unique index if not exists review_shares_one_active_per_review_idx
  on public.review_shares (review_id)
  where revoked_at is null;

create index if not exists review_shares_owner_created_idx
  on public.review_shares (owner_id, created_at desc);

create index if not exists review_shares_active_token_idx
  on public.review_shares (share_token)
  where revoked_at is null;

alter table public.review_shares enable row level security;

create or replace function public.enforce_review_share_ownership()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not exists (
    select 1 from public.hand_reviews
    where review_id = new.review_id
      and user_id = new.owner_id
      and user_id is not null
  ) then
    raise exception 'review share owner mismatch' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_review_share_owner on public.review_shares;
create trigger enforce_review_share_owner
before insert or update of review_id, owner_id on public.review_shares
for each row execute function public.enforce_review_share_ownership();

revoke all on public.review_shares from public, anon, authenticated;
grant all on public.review_shares to service_role;
revoke all on function public.enforce_review_share_ownership() from public, anon, authenticated;
grant execute on function public.enforce_review_share_ownership() to service_role;

commit;
