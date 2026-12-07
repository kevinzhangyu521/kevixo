begin;

insert into auth.users (id, email, created_at) values
  ('11111111-1111-4111-8111-111111111111', 'share-a@example.invalid', now()),
  ('22222222-2222-4222-8222-222222222222', 'share-b@example.invalid', now())
on conflict (id) do nothing;

insert into public.hand_reviews (review_id, user_id) values
  ('share-security-review-a', '11111111-1111-4111-8111-111111111111'),
  ('share-security-review-b', '22222222-2222-4222-8222-222222222222')
on conflict (review_id) do update set user_id = excluded.user_id;

do $$
declare
  token_one text := translate(rtrim(encode(gen_random_bytes(32), 'base64'), '='), '+/', '-_');
  token_two text := translate(rtrim(encode(gen_random_bytes(32), 'base64'), '='), '+/', '-_');
begin
  insert into public.review_shares (review_id, owner_id, share_token)
  values ('share-security-review-a', '11111111-1111-4111-8111-111111111111', token_one);

  begin
    insert into public.review_shares (review_id, owner_id, share_token)
    values ('share-security-review-a', '22222222-2222-4222-8222-222222222222', token_two);
    raise exception 'owner mismatch was accepted';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.review_shares (review_id, owner_id, share_token)
    values ('share-security-review-a', '11111111-1111-4111-8111-111111111111', token_two);
    raise exception 'second active share was accepted';
  exception when unique_violation then null;
  end;

  update public.review_shares set revoked_at = now()
  where share_token = token_one;

  if exists (select 1 from public.review_shares where share_token = token_one and revoked_at is null) then
    raise exception 'revoked token remained active';
  end if;

  insert into public.review_shares (review_id, owner_id, share_token)
  values ('share-security-review-a', '11111111-1111-4111-8111-111111111111', token_two);

  if token_one = token_two then raise exception 'token was reused'; end if;
  if length(token_two) <> 43 then raise exception 'token entropy encoding is wrong'; end if;
end $$;

select case when
  not has_table_privilege('anon', 'public.review_shares', 'select') and
  not has_table_privilege('authenticated', 'public.review_shares', 'select') and
  not has_table_privilege('authenticated', 'public.review_shares', 'insert') and
  has_table_privilege('service_role', 'public.review_shares', 'select') and
  has_table_privilege('service_role', 'public.review_shares', 'insert')
then 'PASS privileges' else 'FAIL privileges' end;

select case when relrowsecurity then 'PASS rls' else 'FAIL rls' end
from pg_class where oid = 'public.review_shares'::regclass;

select 'PASS ownership, concurrency, revoke, recreate';

rollback;
