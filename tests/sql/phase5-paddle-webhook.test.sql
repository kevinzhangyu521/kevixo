-- Run against disposable PostgreSQL/Supabase only, after migrations 019 and 020.
begin;

do $test$
declare
  usr uuid := 'a0010000-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  req uuid := 'b0010000-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  binding jsonb := jsonb_build_object(
    'kind', 'subscription', 'userId', usr, 'customerId', 'ctm_offline', 'status', 'active',
    'nextBilledAt', '2026-02-01T00:00:00Z', 'transactionId', 'txn_fallback');
  sub text := 'sub_kevixo_offline';
  state public.subscriptions%rowtype;
begin
  if has_function_privilege('anon', 'public.apply_kevixo_paddle_event(text,text,timestamptz,text,jsonb,jsonb)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.apply_kevixo_paddle_event(text,text,timestamptz,text,jsonb,jsonb)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.apply_kevixo_paddle_event(text,text,timestamptz,text,jsonb,jsonb)', 'EXECUTE') then
    raise exception 'Webhook RPC permissions are not service-only';
  end if;

  insert into auth.users (id) values (usr);
  insert into public.coach_checkout_attempts (user_id, attempt_id) values (usr, req);

  -- If the transaction write fails after receipt insertion, both are rolled back.
  begin
    perform public.apply_kevixo_paddle_event('evt_bad', 'subscription.created', '2026-01-01', sub,
      binding || '{"nextBilledAt":"invalid-date"}'::jsonb, null);
    raise exception 'Invalid write should have errored';
  exception when invalid_datetime_format then
    null;
  end;
  if exists (select 1 from public.paddle_webhook_events where event_id = 'evt_bad') then
    raise exception 'Orphan receipt after failed subscription write';
  end if;

  -- Early transaction with no subscription ID can repair a lost create response.
  perform public.apply_kevixo_paddle_event('evt_created', 'transaction.created', '2026-01-01', null, null,
    jsonb_build_object('userId', usr, 'attemptId', req, 'transactionId', 'txn_early'));
  perform public.apply_kevixo_paddle_event('evt_created_other', 'transaction.created', '2026-01-01', null, null,
    jsonb_build_object('userId', usr, 'attemptId', req, 'transactionId', 'txn_conflict'));
  if not exists (select 1 from public.coach_checkout_attempts where user_id = usr and paddle_transaction_id = 'txn_early') then
    raise exception 'Verified transaction did not heal an empty attempt or was overwritten';
  end if;

  perform public.apply_kevixo_paddle_event('evt_payment', 'transaction.completed', '2026-01-01T00:00:02.000001Z', sub,
    '{"kind":"payment","transactionId":"txn_paid","status":"completed"}', null);
  perform public.apply_kevixo_paddle_event('evt_adjust', 'adjustment.updated', '2026-01-01T00:00:03.000001Z', sub,
    '{"kind":"adjustment","action":"refund","status":"approved","type":"partial","adjustmentId":"adj_partial"}', null);
  if not exists (select 1 from public.paddle_webhook_events where event_id = 'evt_payment' and billing_effect is not null) then
    raise exception 'Early payment was not durably staged';
  end if;

  if not public.apply_kevixo_paddle_event('evt_bad', 'subscription.created', '2026-01-01', sub, binding, null) then
    raise exception 'Retry did not apply after transaction failure';
  end if;
  if public.apply_kevixo_paddle_event('evt_bad', 'subscription.created', '2026-01-01', sub, binding, null) then
    raise exception 'Repeated event was not deduplicated';
  end if;
  select * into strict state from public.subscriptions where paddle_subscription_id = sub;
  if state.status <> 'active' or state.last_payment_status is distinct from 'completed'
      or state.last_adjustment_status is distinct from 'approved' or state.paddle_transaction_id is distinct from 'txn_paid' then
    raise exception 'Staged metadata did not drain or unexpectedly changed entitlement';
  end if;
  if exists (select 1 from public.paddle_webhook_events where billing_subscription_id = sub) then
    raise exception 'Processed staged billing metadata was not cleared';
  end if;

  perform public.apply_kevixo_paddle_event('evt_full_adjust', 'adjustment.created', '2026-01-01T00:00:04Z', sub,
    '{"kind":"adjustment","action":"refund","status":"approved","type":"full","adjustmentId":"adj_full"}', null);
  select * into strict state from public.subscriptions where paddle_subscription_id = sub;
  if state.status <> 'active' or state.last_adjustment_type is distinct from 'full'
      or state.last_adjustment_id is distinct from 'adj_full' then
    raise exception 'Refund type not recorded separately from entitlement';
  end if;

  -- Scheduled cancellation is still active until the provider sends a new status.
  perform public.apply_kevixo_paddle_event('evt_schedule', 'subscription.updated', '2026-01-01T08:00:00Z', sub,
    binding || '{"scheduledChange":{"action":"cancel","effective_at":"2026-01-02T00:00:00Z"}}', null);
  select * into strict state from public.subscriptions where paddle_subscription_id = sub;
  if state.status <> 'active' or state.scheduled_change ->> 'action' is distinct from 'cancel' then
    raise exception 'Scheduled cancellation incorrectly changed active status or lost schedule';
  end if;
  perform public.apply_kevixo_paddle_event('evt_pause', 'subscription.paused', '2026-01-01T09:00:00Z', sub,
    binding || '{"status":"paused"}', null);
  if not exists (select 1 from public.subscriptions where paddle_subscription_id = sub and status = 'paused') then
    raise exception 'Provider pause was not recorded';
  end if;
  perform public.apply_kevixo_paddle_event('evt_past_due', 'subscription.past_due', '2026-01-01T10:00:00Z', sub,
    binding || '{"status":"past_due"}', null);
  if not exists (select 1 from public.subscriptions where paddle_subscription_id = sub and status = 'past_due') then
    raise exception 'Provider past_due state was not recorded';
  end if;
  perform public.apply_kevixo_paddle_event('evt_resume', 'subscription.resumed', '2026-01-01T11:00:00Z', sub, binding, null);
  if not exists (select 1 from public.subscriptions where paddle_subscription_id = sub and status = 'active') then
    raise exception 'Provider recovery did not restore active status';
  end if;

  perform public.apply_kevixo_paddle_event('evt_cancel', 'subscription.canceled', '2026-01-02', sub,
    binding || '{"status":"canceled"}', null);
  perform public.apply_kevixo_paddle_event('evt_stale_active', 'subscription.activated', '2026-01-01', sub, binding, null);
  perform public.apply_kevixo_paddle_event('evt_stale_payment', 'transaction.payment_failed', '2026-01-01T00:00:02Z', sub,
    '{"kind":"payment","transactionId":"txn_old","status":"past_due"}', null);
  perform public.apply_kevixo_paddle_event('evt_stale_adjust', 'adjustment.created', '2026-01-01T00:00:03Z', sub,
    '{"kind":"adjustment","action":"refund","status":"pending_approval"}', null);
  select * into strict state from public.subscriptions where paddle_subscription_id = sub;
  if state.status <> 'canceled' or state.last_payment_status is distinct from 'completed'
      or state.last_adjustment_status is distinct from 'approved' or state.paddle_transaction_id is distinct from 'txn_paid' then
    raise exception 'Stale event overwrote newer state or changed entitlement';
  end if;
end;
$test$;

rollback;
