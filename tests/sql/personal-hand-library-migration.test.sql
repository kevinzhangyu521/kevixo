\set ON_ERROR_STOP on

do $$
begin
  if current_setting('server_version') <> '16.16' then
    raise exception 'Expected PostgreSQL 16.16, got %', current_setting('server_version');
  end if;

  if not exists (
    select 1 from public.hand_reviews
    where review_id = 'historical_ai_review'
      and analysis_kind = 'ai_review'
      and review_json->>'grade' = 'B'
      and local_analysis_json is null
  ) then
    raise exception 'Historical AI review was not preserved';
  end if;

  if has_table_privilege('anon', 'public.hand_reviews', 'insert')
     or has_table_privilege('anon', 'public.hand_reviews', 'select')
     or has_table_privilege('authenticated', 'public.hand_reviews', 'insert')
     or has_table_privilege('authenticated', 'public.hand_reviews', 'select')
     or exists (
       select 1
       from pg_class c,
       lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) acl
       where c.oid = 'public.hand_reviews'::regclass
         and acl.grantee = 0
         and acl.privilege_type in ('INSERT', 'SELECT', 'UPDATE', 'DELETE')
     ) then
    raise exception 'Client roles retain direct hand_reviews access';
  end if;
end;
$$;

-- Simulate the current production writer after 018 but before new application
-- deployment: it supplies only the pre-018 AI Review columns.
insert into public.hand_reviews (
  review_id, hand_history, review_json, grade, confidence, difficulty,
  user_id, review_source, decision_theme
) values (
  'old_code_after_018', 'synthetic old writer hand',
  '{"grade":"A","keyLesson":"Old writer remains compatible."}'::jsonb,
  'A', 90, 'easy',
  '11111111-1111-4111-8111-111111111111',
  'hand_history', 'thin_river_value'
);

do $$
begin
  if not exists (
    select 1 from public.hand_reviews
    where review_id = 'old_code_after_018'
      and analysis_kind = 'ai_review'
      and review_json->>'grade' = 'A'
  ) then
    raise exception 'Pre-018 production writer is not compatible with the migrated schema';
  end if;
end;
$$;

do $$
begin
  begin
    insert into public.hand_reviews (review_id, hand_history, review_json, analysis_kind)
    values ('invalid_ai_null', 'synthetic', null, 'ai_review');
    raise exception 'NULL AI payload was accepted';
  exception when check_violation then null;
  end;

  begin
    insert into public.hand_reviews (
      review_id, hand_history, review_json, analysis_kind, user_id, save_request_id, local_analysis_json
    ) values (
      'invalid_local_null', 'synthetic', null, 'local_analysis',
      '11111111-1111-4111-8111-111111111111',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', null
    );
    raise exception 'NULL Local Analysis payload was accepted';
  exception when check_violation then null;
  end;
end;
$$;

insert into public.hand_reviews (
  review_id, hand_history, review_json, analysis_kind, user_id,
  local_analysis_json, save_request_id, ai_version
) values
  (
    'local_a', 'synthetic local A', null, 'local_analysis',
    '11111111-1111-4111-8111-111111111111',
    '{"version":1,"hand":{},"summary":{}}'::jsonb,
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'local-v1'
  ),
  (
    'local_b', 'synthetic local B', null, 'local_analysis',
    '22222222-2222-4222-8222-222222222222',
    '{"version":1,"hand":{},"summary":{}}'::jsonb,
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'local-v1'
  );

do $$
begin
  begin
    insert into public.hand_reviews (
      review_id, hand_history, review_json, analysis_kind, user_id,
      local_analysis_json, save_request_id, ai_version
    ) values (
      'local_a_duplicate', 'synthetic local A duplicate', null, 'local_analysis',
      '11111111-1111-4111-8111-111111111111',
      '{"version":1,"hand":{},"summary":{}}'::jsonb,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'local-v1'
    );
    raise exception 'Owner-scoped idempotency constraint was bypassed';
  exception when unique_violation then null;
  end;
end;
$$;

do $$
begin
  begin
    execute 'set local role anon';
    execute $sql$insert into public.hand_reviews (review_id, hand_history, review_json)
      values ('anon_write', 'synthetic', '{}'::jsonb)$sql$;
    raise exception 'Anonymous insert was accepted';
  exception when insufficient_privilege then null;
  end;
  reset role;
end;
$$;

insert into public.review_shares (review_id, owner_id, share_token)
values (
  'local_a',
  '11111111-1111-4111-8111-111111111111',
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
);

do $$
begin
  begin
    insert into public.review_shares (review_id, owner_id, share_token)
    values (
      'local_a',
      '22222222-2222-4222-8222-222222222222',
      'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB'
    );
    raise exception 'Cross-owner share authorization was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

delete from public.hand_reviews
where review_id = 'local_a'
  and user_id = '11111111-1111-4111-8111-111111111111';

do $$
begin
  if exists (select 1 from public.review_shares where review_id = 'local_a') then
    raise exception 'Deleting the review did not cascade to review_shares';
  end if;
  if not exists (
    select 1 from public.hand_reviews
    where review_id = 'local_b'
      and user_id = '22222222-2222-4222-8222-222222222222'
  ) then
    raise exception 'Deleting A affected B';
  end if;
end;
$$;

-- A pre-Phase-4A reader sees this NULL report row. This is evidence that an
-- application rollback after Local Analysis data exists is not backward-safe.
select review_id, review_json is null as old_reader_receives_null_report
from public.hand_reviews
where analysis_kind = 'local_analysis'
order by review_id;

select 'phase4a migration database tests passed' as result;
