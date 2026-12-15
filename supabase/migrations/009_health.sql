-- =====================================================================
-- 009_health.sql  ·  Programme health: one row per batch-module (Overview + Batch comparison)
-- Run after 006_fixes.sql. Independent of the 007/008 add-on files.
--
-- Returns, for every batch-module that matches the filters:
--   response rate (same rule as Dashboard 2), the four average ratings,
--   and how many 1–2 star answers each rating got.
-- The severity bands (Critical / Needs attention / Watch / Good) are worked out
-- in the website from these numbers, in one settings file: lib/dashboard/severity.ts.
-- Runs with the caller's rights, so only logged-in staff get data.
-- =====================================================================

create or replace function dash_health(
  p_course text default null, p_batch text default null, p_trainer int default null,
  p_from date default null, p_to date default null)
returns table (batch_module_id smallint, batch_code text, course text, module_id smallint, module_name text,
               trainer_id smallint, trainer_name text, learners int, responders int, rate numeric,
               responses int, teaching numeric, content numeric, pace numeric, overall numeric,
               low_teaching int, low_content int, low_pace int, low_overall int)
language sql stable as $$
  with f as (select * from dash_filtered(p_course, p_batch, p_trainer, p_from, p_to)),
  agg as (
    select f.batch_module_id,
           count(*)::int                                  as responses,
           round(avg(f.teaching), 2)                      as teaching,
           round(avg(f.content), 2)                       as content,
           round(avg(f.pace), 2)                          as pace,
           round(avg(f.overall), 2)                       as overall,
           count(*) filter (where f.teaching <= 2)::int   as low_teaching,
           count(*) filter (where f.content  <= 2)::int   as low_content,
           count(*) filter (where f.pace     <= 2)::int   as low_pace,
           count(*) filter (where f.overall  <= 2)::int   as low_overall
    from f group by f.batch_module_id)
  select r.batch_module_id, r.batch_code, r.course, r.module_id, r.module_name,
         r.trainer_id, r.trainer_name, r.learners, r.responders, r.rate,
         coalesce(a.responses, 0), a.teaching, a.content, a.pace, a.overall,
         coalesce(a.low_teaching, 0), coalesce(a.low_content, 0), coalesce(a.low_pace, 0), coalesce(a.low_overall, 0)
  from dash_response_rates(p_course, p_batch, p_trainer, p_from, p_to) r
  left join agg a on a.batch_module_id = r.batch_module_id
  order by r.batch_code, r.module_name
$$;

revoke execute on function dash_health(text, text, int, date, date) from public, anon;
grant  execute on function dash_health(text, text, int, date, date) to authenticated, service_role;
