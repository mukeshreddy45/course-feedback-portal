-- =====================================================================
-- 007_learner_sync.sql  ·  Log for the enrolment-system learner sync (add-on)
-- Run after 006_fixes.sql.
-- =====================================================================

-- One row per call to POST /api/integrations/learners.
-- Stores counts and reasons only: no names, emails or phone numbers.
create table sync_log (
  sync_id      bigint generated always as identity primary key,
  run_at       timestamptz not null default now(),
  source       text not null default 'enrolment-api',
  received     integer not null check (received >= 0),
  created      integer not null check (created >= 0),
  updated      integer not null check (updated >= 0),
  rejected     integer not null check (rejected >= 0),
  rejections   jsonb not null default '[]'::jsonb,   -- [{ "row": 3, "learner_id": "L1301", "reason": "Unknown batch DS-JAN27" }]
  check (received = created + updated + rejected)
);

alter table sync_log enable row level security;
revoke all on sync_log from anon, authenticated;
grant all on sync_log to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on sync_log to authenticated;
create policy staff_read on sync_log for select to authenticated using (is_staff());

-- Include it in the /status and /data row counts.
create or replace view table_counts
with (security_invoker = true) as
select 'batches'            as table_name, count(*) as row_count from batches
union all select 'learners',            count(*) from learners
union all select 'trainers',            count(*) from trainers
union all select 'modules',             count(*) from modules
union all select 'module_aliases',      count(*) from module_aliases
union all select 'batch_modules',       count(*) from batch_modules
union all select 'raw_feedback',        count(*) from raw_feedback
union all select 'feedback_responses',  count(*) from feedback_responses
union all select 'rejected_responses',  count(*) from rejected_responses
union all select 'action_items',        count(*) from action_items
union all select 'action_item_history', count(*) from action_item_history
union all select 'data_quality_log',    count(*) from data_quality_log
union all select 'staff',               count(*) from staff
union all select 'themes',              count(*) from themes
union all select 'theme_examples',      count(*) from theme_examples
union all select 'comment_themes',      count(*) from comment_themes
union all select 'sync_log',            count(*) from sync_log;
