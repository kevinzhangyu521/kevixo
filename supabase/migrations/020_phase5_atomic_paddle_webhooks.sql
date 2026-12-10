-- Apply only to an authorized database after 019. No billing policy changes.
-- Pending fields carry only payment/adjustment metadata, never the raw webhook.
alter table public.paddle_webhook_events
  add column if not exists billing_subscription_id text,
  add column if not exists billing_effect jsonb;

create index if not exists paddle_webhook_events_pending_billing_idx
  on public.paddle_webhook_events (billing_subscription_id, occurred_at desc)
  where billing_effect is not null;

alter table public.subscriptions
  add column if not exists last_payment_occurred_at timestamptz,
  add column if not exists last_adjustment_occurred_at timestamptz,
  add column if not exists last_adjustment_type text,
  add column if not exists last_adjustment_id text;

create or replace function public.apply_kevixo_paddle_event(
  p_event_id text,
  p_event_type text,
  p_occurred_at timestamptz,
  p_subscription_id text,
  p_effect jsonb,
  p_attempt jsonb
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  payment record;
  adjustment record;
  effect_kind text := p_effect ->> 'kind';
  expected_user uuid := (p_effect ->> 'userId')::uuid;
begin
  if p_event_id is null or p_event_id = '' or p_event_type is null or p_occurred_at is null then
    raise exception 'Incomplete Paddle event';
  end if;

  -- Serialize effects for the same provider subscription, including events
  -- that arrive before the subscription exists. The lock is scoped to this RPC.
  if p_subscription_id is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_subscription_id, 7020));
  end if;

  insert into public.paddle_webhook_events (
    event_id, event_type, occurred_at, analytics_status,
    billing_subscription_id, billing_effect
  ) values (
    p_event_id, p_event_type, p_occurred_at,
    case when p_event_type = 'transaction.completed' then 'pending' else 'not_applicable' end,
    case when effect_kind in ('payment', 'adjustment') then p_subscription_id end,
    case when effect_kind in ('payment', 'adjustment') and p_subscription_id is not null then p_effect end
  )
  on conflict (event_id) do nothing;
  if not found then return false; end if;

  if effect_kind = 'subscription' then
    if p_subscription_id is null or expected_user is null or p_effect ->> 'customerId' is null
      or p_effect ->> 'status' is null then
      raise exception 'Incomplete bound Paddle subscription';
    end if;
    if exists (
      select 1 from public.subscriptions
       where paddle_subscription_id = p_subscription_id
         and (user_id <> expected_user or provider <> 'paddle')
    ) then
      raise exception 'Paddle subscription ownership changed';
    end if;

    insert into public.subscriptions as current (
      user_id, provider, plan, status, paddle_customer_id, paddle_subscription_id,
      paddle_transaction_id, current_period_end, next_billed_at, scheduled_change,
      last_event_occurred_at, is_internal
    ) values (
      expected_user, 'paddle', 'coach', p_effect ->> 'status',
      p_effect ->> 'customerId', p_subscription_id, p_effect ->> 'transactionId',
      (p_effect ->> 'nextBilledAt')::timestamptz, (p_effect ->> 'nextBilledAt')::timestamptz,
      nullif(p_effect -> 'scheduledChange', 'null'::jsonb), p_occurred_at,
      coalesce((p_effect ->> 'internal')::boolean, false)
    )
    on conflict (paddle_subscription_id) where paddle_subscription_id is not null
    do update set
      status = excluded.status,
      paddle_customer_id = excluded.paddle_customer_id,
      paddle_transaction_id = case when current.last_payment_occurred_at is not null
        then current.paddle_transaction_id else coalesce(excluded.paddle_transaction_id, current.paddle_transaction_id) end,
      current_period_end = excluded.current_period_end,
      next_billed_at = excluded.next_billed_at,
      scheduled_change = excluded.scheduled_change,
      last_event_occurred_at = excluded.last_event_occurred_at,
      is_internal = current.is_internal or excluded.is_internal,
      updated_at = now()
    where current.last_event_occurred_at is null
       or current.last_event_occurred_at < excluded.last_event_occurred_at;
  end if;

  if p_attempt is not null and p_attempt <> 'null'::jsonb then
    -- A verified Paddle transaction can recover a lost create response. Never
    -- replace a different transaction or relax the existing account hold.
    update public.coach_checkout_attempts
       set paddle_transaction_id = p_attempt ->> 'transactionId'
     where user_id = (p_attempt ->> 'userId')::uuid
       and attempt_id = (p_attempt ->> 'attemptId')::uuid
       and paddle_transaction_id is null;
  end if;

  if p_subscription_id is not null and exists (
    select 1 from public.subscriptions
     where paddle_subscription_id = p_subscription_id and provider = 'paddle'
  ) then
    select occurred_at, billing_effect into payment
      from public.paddle_webhook_events
     where billing_subscription_id = p_subscription_id and billing_effect ->> 'kind' = 'payment'
     order by occurred_at desc, event_id desc limit 1;

    if found then
      update public.subscriptions
         set paddle_transaction_id = coalesce(payment.billing_effect ->> 'transactionId', paddle_transaction_id),
             last_payment_status = payment.billing_effect ->> 'status',
             last_payment_occurred_at = payment.occurred_at,
             updated_at = now()
       where paddle_subscription_id = p_subscription_id and provider = 'paddle'
         and (last_payment_occurred_at is null or last_payment_occurred_at < payment.occurred_at);
    end if;

    select occurred_at, billing_effect into adjustment
      from public.paddle_webhook_events
     where billing_subscription_id = p_subscription_id and billing_effect ->> 'kind' = 'adjustment'
     order by occurred_at desc, event_id desc limit 1;

    if found then
      update public.subscriptions
         set last_adjustment_action = adjustment.billing_effect ->> 'action',
             last_adjustment_status = adjustment.billing_effect ->> 'status',
             last_adjustment_type = adjustment.billing_effect ->> 'type',
             last_adjustment_id = adjustment.billing_effect ->> 'adjustmentId',
             last_adjustment_occurred_at = adjustment.occurred_at,
             updated_at = now()
       where paddle_subscription_id = p_subscription_id and provider = 'paddle'
         and (last_adjustment_occurred_at is null or last_adjustment_occurred_at < adjustment.occurred_at);
    end if;

    update public.paddle_webhook_events
       set billing_effect = null, billing_subscription_id = null
     where billing_subscription_id = p_subscription_id and billing_effect is not null;
  end if;
  return true;
end;
$$;

revoke all on function public.apply_kevixo_paddle_event(text, text, timestamptz, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.apply_kevixo_paddle_event(text, text, timestamptz, text, jsonb, jsonb)
  to service_role;
