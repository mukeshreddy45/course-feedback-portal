-- =====================================================================
-- 003_views.sql  ·  One shared view for every dashboard
-- Run after 002_security.sql.
-- =====================================================================

-- Each clean response joined to its learner, batch, course, module and trainer.
-- security_invoker = true: the view obeys the caller's RLS rules,
-- so the public still sees nothing and staff see everything.
create view feedback_enriched
with (security_invoker = true) as
select
  fr.response_id,
  fr.submitted_at,
  (fr.submitted_at at time zone 'Asia/Kolkata')::date                    as submitted_date_ist,
  date_trunc('week', fr.submitted_at at time zone 'Asia/Kolkata')::date as week_start_ist,  -- Monday
  fr.source,
  l.learner_id,
  l.name            as learner_name,
  l.email           as learner_email,
  b.batch_code,
  b.course,
  b.start_date      as batch_start_date,
  bm.batch_module_id,
  m.module_id,
  m.name            as module_name,
  t.trainer_id,
  t.name            as trainer_name,
  fr.teaching,
  fr.content,
  fr.pace,
  fr.overall,
  fr.liked,
  fr.improve
from feedback_responses fr
join learners      l  on l.learner_id       = fr.learner_id
join batches       b  on b.batch_code       = fr.batch_code
join batch_modules bm on bm.batch_module_id = fr.batch_module_id
join modules       m  on m.module_id        = bm.module_id
join trainers      t  on t.trainer_id       = bm.trainer_id;

revoke all    on feedback_enriched from anon, authenticated;
grant  select on feedback_enriched to authenticated, service_role;

-- Row counts per table, for the data-health check (numbers only, no personal data).
create view table_counts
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
union all select 'staff',               count(*) from staff;

revoke all    on table_counts from anon, authenticated;
grant  select on table_counts to authenticated, service_role;
