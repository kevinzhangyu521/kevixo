-- Synthetic-only contract tests. Run after the migration in a disposable test DB.
begin;
insert into auth.users (id, email, created_at, email_confirmed_at, is_anonymous) values
  ('11111111-1111-4111-8111-111111111101','old@example.invalid', now()-interval '2 days', now(), false),
  ('11111111-1111-4111-8111-111111111102','pending@example.invalid', now(), null, false),
  ('11111111-1111-4111-8111-111111111103','confirmed@example.invalid', now(), now(), false),
  ('11111111-1111-4111-8111-111111111104','anonymous@example.invalid', now(), now(), true),
  ('11111111-1111-4111-8111-111111111105','test@example.invalid', now(), now(), false);
update public.profiles set is_test_account=true where id='11111111-1111-4111-8111-111111111105';
do $$
declare
  j record;
  k record;
  s text := repeat('a', 64);
  fail_id uuid := '11111111-1111-4111-8111-111111111102';
begin
  if exists(select 1 from public.claim_kevixo_signup_notices(s)) then raise exception 'disabled claim'; end if;
  if has_function_privilege('anon','public.claim_kevixo_signup_notices(text)','execute')
    or has_function_privilege('authenticated','public.claim_kevixo_signup_notices(text)','execute')
    or has_function_privilege('authenticated','public.finish_kevixo_signup_notice(uuid,uuid,text)','execute')
    or has_table_privilege('authenticated','public.kevixo_signup_notice_queue','select')
  then raise exception 'public access'; end if;

  update public.kevixo_signup_notice_settings set enabled_from=now()-interval '1 day';
  select * into strict j from public.claim_kevixo_signup_notices(s);
  if j.email<>'confirmed@example.invalid' then raise exception 'only eligible account should be claimed'; end if;
  if exists(select 1 from public.claim_kevixo_signup_notices(s)) then raise exception 'duplicate lease'; end if;
  if public.finish_kevixo_signup_notice(j.user_id,gen_random_uuid(),'sent') then raise exception 'wrong lease'; end if;
  if not public.finish_kevixo_signup_notice(j.user_id,j.lease_token,'sent') then raise exception 'receipt'; end if;
  -- The unconfirmed account becomes eligible without invoking a browser callback.
  update auth.users set email_confirmed_at=now() where id=fail_id;
  select * into strict k from public.claim_kevixo_signup_notices(s);
  if k.user_id<>fail_id then raise exception 'confirmed later'; end if;
  if not public.finish_kevixo_signup_notice(k.user_id,k.lease_token,'provider_throttled') then raise exception 'retry receipt'; end if;
  if exists(select 1 from public.claim_kevixo_signup_notices(s)) then raise exception 'retry must back off'; end if;
  update public.kevixo_signup_notice_queue set next_attempt_at=now()-interval '1 minute' where user_id=fail_id;
  select * into strict j from public.claim_kevixo_signup_notices(s);
  if j.email<>k.email or j.lease_token=k.lease_token then raise exception 'retry payload/lease'; end if;
  update public.kevixo_signup_notice_queue
    set first_attempt_at=now()-interval '21 hours', lease_until=now()-interval '1 minute' where user_id=fail_id;
  if exists(select 1 from public.claim_kevixo_signup_notices(s)) then raise exception 'expired should not resend'; end if;
  if not exists(select 1 from public.kevixo_signup_notice_queue where user_id=fail_id and state='failed'
   and email is null and last_error='retry_window_expired') then raise exception 'expired state'; end if;
  if not exists(select 1 from public.kevixo_signup_notice_queue where state='sent' and email is null) then raise exception 'sent snapshot not erased'; end if;
end $$;
rollback;
