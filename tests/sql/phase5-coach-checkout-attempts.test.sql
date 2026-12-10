-- Run only against a disposable database with migrations up to 019.
begin;
insert into auth.users (id) values ('8f29fc55-a50c-49e8-b096-88870bb19168');
insert into public.coach_checkout_attempts (user_id, attempt_id)
values ('8f29fc55-a50c-49e8-b096-88870bb19168', '6263c449-dc50-401c-bc69-cbe21c00ba74');
do $$
begin
  begin
    insert into public.coach_checkout_attempts (user_id, attempt_id)
    values ('8f29fc55-a50c-49e8-b096-88870bb19168', 'ed7dbdc3-09e2-4260-ad02-baee78884b00');
    raise exception 'Duplicate checkout reservation was permitted';
  exception when unique_violation then
    null;
  end;
  if (select paddle_transaction_id is not null from public.coach_checkout_attempts
     where user_id = '8f29fc55-a50c-49e8-b096-88870bb19168') then
    raise exception 'Conflicting reservation changed the saved attempt';
  end if;
  if has_table_privilege('anon', 'public.coach_checkout_attempts', 'SELECT')
     or has_table_privilege('authenticated', 'public.coach_checkout_attempts', 'INSERT')
     or not has_table_privilege('service_role', 'public.coach_checkout_attempts', 'UPDATE') then
    raise exception 'Checkout state must only be accessible by service role';
  end if;
end $$;
rollback;
