-- Analytics attribution and reliable Paddle purchase delivery.
-- Backward compatible: existing rows remain external unless they were explicitly marked later.

alter table public.growth_events
add column if not exists is_internal boolean not null default false;

alter table public.hand_reviews
add column if not exists is_internal boolean not null default false;

alter table public.subscriptions
add column if not exists is_internal boolean not null default false;

alter table public.paddle_webhook_events
add column if not exists analytics_status text not null default 'not_applicable',
add column if not exists analytics_attempts integer not null default 0,
add column if not exists analytics_last_error text null,
add column if not exists analytics_sent_at timestamptz null;

alter table public.paddle_webhook_events
drop constraint if exists paddle_webhook_events_analytics_status_check;

alter table public.paddle_webhook_events
add constraint paddle_webhook_events_analytics_status_check
check (analytics_status in ('not_applicable', 'pending', 'failed', 'sent', 'skipped'));

create index if not exists growth_events_external_created_at_idx
on public.growth_events (created_at desc)
where is_internal = false;

create index if not exists hand_reviews_external_created_at_idx
on public.hand_reviews (created_at desc)
where is_internal = false;

create index if not exists paddle_webhook_events_analytics_retry_idx
on public.paddle_webhook_events (analytics_status, processed_at)
where analytics_status in ('pending', 'failed');
