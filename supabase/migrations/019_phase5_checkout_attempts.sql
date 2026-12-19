-- Private, durable reservation for one unresolved Coach checkout per account.
-- No automatic expiry: a provider timeout may have created a payable transaction.
create table if not exists public.coach_checkout_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempt_id uuid not null unique,
  paddle_transaction_id text unique,
  created_at timestamptz not null default now()
);
alter table public.coach_checkout_attempts enable row level security;
revoke all on table public.coach_checkout_attempts from public, anon, authenticated;
grant select, insert, update, delete on table public.coach_checkout_attempts to service_role;
