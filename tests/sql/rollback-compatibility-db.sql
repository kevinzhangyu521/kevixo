\set ON_ERROR_STOP on

insert into public.hand_reviews (
  review_id, hand_history, review_json, analysis_kind, user_id,
  local_analysis_json, save_request_id, ai_version
) values (
  'local_after_phase4a', 'synthetic local hand', null, 'local_analysis',
  '11111111-1111-4111-8111-111111111111',
  '{"version":1,"hand":{},"summary":{}}'::jsonb,
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'local-v1'
);

-- Simulates the pre-Phase-4A server writer after Migration 018.
insert into public.hand_reviews (
  review_id, hand_history, review_json, grade, confidence, difficulty,
  user_id, review_source
) values (
  'old_writer_after_018', 'synthetic AI hand',
  '{"grade":"A","keyLesson":"compatible"}'::jsonb,
  'A', 90, 'easy',
  '11111111-1111-4111-8111-111111111111', 'hand_history'
);

\echo '--- ROLLBACK COMPAT AI-ONLY READS ---'
select review_id, review_json->>'grade' grade
from public.hand_reviews
where user_id = '11111111-1111-4111-8111-111111111111'
  and review_json is not null
order by review_id;

select count(*) as ai_stats_count
from public.hand_reviews
where review_json is not null;

select count(*) as local_public_share_candidates
from public.hand_reviews
where review_id = 'local_after_phase4a'
  and review_json is not null;

\echo '--- PHASE4A RESTORE READ ---'
select
  review_id,
  analysis_kind,
  local_analysis_json->>'version' payload_version,
  save_request_id
from public.hand_reviews
where review_id = 'local_after_phase4a';
