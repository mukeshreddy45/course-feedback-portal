-- =====================================================================
-- 005_dashboards.sql  ·  One SQL function per dashboard (Stage 6)
-- Run after 004_comment_themes.sql.
--
-- Every function runs with the CALLER's rights (security invoker), so the
-- access rules still apply: logged-in staff get data, everyone else gets nothing.
-- Filters (all optional; null = all):
--   p_course  text   e.g. 'Data Science'
--   p_batch   text   e.g. 'DS-NOV26'
--   p_trainer int    trainer_id
--   p_from    date   first day (IST), inclusive
--   p_to      date   last day (IST), inclusive
-- =====================================================================

-- Clean responses after the four filters. Every dashboard starts here.
create or replace function dash_filtered(
  p_course text default null, p_batch text default null, p_trainer int default null,
  p_from date default null, p_to date default null)
returns setof feedback_enriched
language sql stable as $$
  select * from feedback_enriched f
  where (p_course  is null or f.course = p_course)
    and (p_batch   is null or f.batch_code = p_batch)
    and (p_trainer is null or f.trainer_id = p_trainer)
    and (p_from    is null or f.submitted_date_ist >= p_from)
    and (p_to      is null or f.submitted_date_ist <= p_to)
$$;

-- ---------------------------------------------------------------------
-- Dashboard 1: Overview
-- ---------------------------------------------------------------------
create or replace function dash_overview(
  p_course text default null, p_batch text default null, p_trainer int default null,
  p_from date default null, p_to date default null)
returns json
language sql stable as $$
  with f as (select * from dash_filtered(p_course, p_batch, p_trainer, p_from, p_to))
  select json_build_object(
    'responses', (select count(*) from f),
    'learners',  (select count(distinct learner_id) from f),
    'teaching',  (select round(avg(teaching), 2) from f),
    'content',   (select round(avg(content), 2) from f),
    'pace',      (select round(avg(pace), 2) from f),
    'overall',   (select round(avg(overall), 2) from f),
    'rejected',  (select count(*) from rejected_responses),   -- not filtered: most rejected rows have no batch or trainer
    'last_import', (select json_build_object('raw', raw_rows, 'accepted', accepted, 'rejected', rejected,
                                             'duplicates', duplicates, 'run_at', run_at)
                    from data_quality_log order by run_id desc limit 1),
    'weekly', coalesce((
      select json_agg(w order by w.week_start)
      from (select week_start_ist as week_start, round(avg(overall), 2) as avg_overall, count(*) as responses
            from f group by week_start_ist) w), '[]'::json)
  )
$$;

-- ---------------------------------------------------------------------
-- Dashboard 2: Batch comparison
-- Response rate per batch-module = unique learners who responded / learners in the batch x 100
-- ---------------------------------------------------------------------
create or replace function dash_response_rates(
  p_course text default null, p_batch text default null, p_trainer int default null,
  p_from date default null, p_to date default null)
returns table (batch_code text, course text, batch_module_id smallint, module_id smallint, module_name text,
               trainer_id smallint, trainer_name text, learners int, responders int, rate numeric)
language sql stable as $$
  select x.*, case when x.learners = 0 then 0 else round(100.0 * x.responders / x.learners, 1) end as rate
  from (
    select bm.batch_code, b.course, bm.batch_module_id, m.module_id, m.name as module_name,
           t.trainer_id, t.name as trainer_name,
           (select count(*) from learners l where l.batch_code = bm.batch_code)::int as learners,
           (select count(distinct fr.learner_id) from feedback_responses fr
             where fr.batch_module_id = bm.batch_module_id
               and (p_from is null or (fr.submitted_at at time zone 'Asia/Kolkata')::date >= p_from)
               and (p_to   is null or (fr.submitted_at at time zone 'Asia/Kolkata')::date <= p_to))::int as responders
    from batch_modules bm
    join batches  b on b.batch_code = bm.batch_code
    join modules  m on m.module_id  = bm.module_id
    join trainers t on t.trainer_id = bm.trainer_id
    where (p_course  is null or b.course = p_course)
      and (p_batch   is null or bm.batch_code = p_batch)
      and (p_trainer is null or bm.trainer_id = p_trainer)
  ) x
  order by x.batch_code, x.module_name
$$;

create or replace function dash_batches(
  p_course text default null, p_batch text default null, p_trainer int default null,
  p_from date default null, p_to date default null)
returns table (batch_code text, course text, start_date date, learners int, responses int,
               teaching numeric, content numeric, pace numeric, overall numeric,
               response_rate numeric, low_response_modules int)
language sql stable as $$
  with rr as (
    select r.batch_code, round(avg(r.rate), 1) as rate, count(*) filter (where r.rate < 50)::int as low
    from dash_response_rates(p_course, p_batch, p_trainer, p_from, p_to) r group by r.batch_code),
  f as (select * from dash_filtered(p_course, p_batch, p_trainer, p_from, p_to))
  select b.batch_code, b.course, b.start_date,
         (select count(*) from learners l where l.batch_code = b.batch_code)::int,
         count(f.response_id)::int,
         round(avg(f.teaching), 2), round(avg(f.content), 2), round(avg(f.pace), 2), round(avg(f.overall), 2),
         rr.rate, rr.low
  from batches b
  join rr on rr.batch_code = b.batch_code
  left join f on f.batch_code = b.batch_code
  group by b.batch_code, b.course, b.start_date, rr.rate, rr.low
  order by b.course, b.start_date, b.batch_code
$$;

-- ---------------------------------------------------------------------
-- Dashboard 3: Pending feedback for one batch-module
-- (Date range does not apply: "pending" means never submitted.)
-- ---------------------------------------------------------------------
create or replace function dash_pending(p_batch_module_id int)
returns table (learner_id text, learner_name text, email text, phone text, batch_code text,
               module_name text, trainer_name text, status text)
language sql stable as $$
  select l.learner_id, l.name, l.email, l.phone, l.batch_code, m.name, t.name, 'Pending'::text
  from batch_modules bm
  join learners l on l.batch_code = bm.batch_code
  join modules  m on m.module_id  = bm.module_id
  join trainers t on t.trainer_id = bm.trainer_id
  where bm.batch_module_id = p_batch_module_id
    and not exists (select 1 from feedback_responses fr
                    where fr.learner_id = l.learner_id and fr.batch_module_id = bm.batch_module_id)
  order by l.name
$$;

-- ---------------------------------------------------------------------
-- Dashboard 4: One module across every batch that studied it
-- ---------------------------------------------------------------------
create or replace function dash_module_compare(
  p_module_id int,
  p_course text default null, p_batch text default null, p_trainer int default null,
  p_from date default null, p_to date default null)
returns table (batch_code text, course text, start_date date, trainer_id smallint, trainer_name text,
               responses int, teaching numeric, content numeric, pace numeric, overall numeric)
language sql stable as $$
  with f as (select * from dash_filtered(p_course, p_batch, p_trainer, p_from, p_to))
  select bm.batch_code, b.course, b.start_date, t.trainer_id, t.name,
         count(f.response_id)::int,
         round(avg(f.teaching), 2), round(avg(f.content), 2), round(avg(f.pace), 2), round(avg(f.overall), 2)
  from batch_modules bm
  join batches  b on b.batch_code = bm.batch_code
  join trainers t on t.trainer_id = bm.trainer_id
  left join f on f.batch_module_id = bm.batch_module_id
  where bm.module_id = p_module_id
    and (p_course  is null or b.course = p_course)
    and (p_batch   is null or bm.batch_code = p_batch)
    and (p_trainer is null or bm.trainer_id = p_trainer)
  group by bm.batch_code, b.course, b.start_date, t.trainer_id, t.name
  order by b.start_date, bm.batch_code
$$;

-- ---------------------------------------------------------------------
-- Dashboard 5: Trainer profile (uses the correct batch-module-trainer assignment)
-- ---------------------------------------------------------------------
create or replace function dash_trainer(
  p_trainer_id int,
  p_course text default null, p_batch text default null,
  p_from date default null, p_to date default null)
returns json
language sql stable as $$
  with f as (select * from dash_filtered(p_course, p_batch, p_trainer_id, p_from, p_to))
  select json_build_object(
    'trainer',   (select name from trainers where trainer_id = p_trainer_id),
    'responses', (select count(*) from f),
    'teaching',  (select round(avg(teaching), 2) from f),
    'content',   (select round(avg(content), 2) from f),
    'pace',      (select round(avg(pace), 2) from f),
    'overall',   (select round(avg(overall), 2) from f),
    'weekly', coalesce((select json_agg(w order by w.week_start) from (
        select week_start_ist as week_start, count(*) as responses,
               round(avg(teaching), 2) as teaching, round(avg(content), 2) as content,
               round(avg(pace), 2) as pace, round(avg(overall), 2) as overall
        from f group by week_start_ist) w), '[]'::json),
    'by_batch', coalesce((select json_agg(x order by x.batch_code) from (
        select batch_code, course, count(*) as responses,
               round(avg(teaching), 2) as teaching, round(avg(content), 2) as content,
               round(avg(pace), 2) as pace, round(avg(overall), 2) as overall
        from f group by batch_code, course) x), '[]'::json),
    'by_module', coalesce((select json_agg(x order by x.module_name) from (
        select module_name, count(*) as responses,
               round(avg(teaching), 2) as teaching, round(avg(content), 2) as content,
               round(avg(pace), 2) as pace, round(avg(overall), 2) as overall
        from f group by module_name) x), '[]'::json),
    'comments', coalesce((select json_agg(c order by c.submitted_at desc) from (
        select response_id, submitted_at, learner_name, batch_code, module_name, overall, liked, improve
        from f where liked is not null or improve is not null) c), '[]'::json)
  )
$$;

-- ---------------------------------------------------------------------
-- Dashboard 6: Needs attention (batch-modules with average overall below 3)
-- ---------------------------------------------------------------------
create or replace function dash_attention(
  p_course text default null, p_batch text default null, p_trainer int default null,
  p_from date default null, p_to date default null)
returns table (batch_module_id smallint, course text, batch_code text, module_name text, trainer_name text,
               avg_overall numeric, responses int, comments json,
               action_status text, action_note text, action_taken_at timestamptz,
               action_updated_at timestamptz, action_updated_by text)
language sql stable as $$
  with f as (select * from dash_filtered(p_course, p_batch, p_trainer, p_from, p_to)),
  g as (
    select f.batch_module_id, f.course, f.batch_code, f.module_name, f.trainer_name,
           round(avg(f.overall), 2) as avg_overall, count(*)::int as responses
    from f group by f.batch_module_id, f.course, f.batch_code, f.module_name, f.trainer_name
    having avg(f.overall) < 3)
  select g.batch_module_id, g.course, g.batch_code, g.module_name, g.trainer_name, g.avg_overall, g.responses,
         coalesce((select json_agg(c order by c.overall, c.submitted_at desc) from (
            select f.learner_name, f.overall, f.liked, f.improve, f.submitted_at
            from f where f.batch_module_id = g.batch_module_id
              and (f.liked is not null or f.improve is not null)) c), '[]'::json),
         a.status, a.note, a.action_taken_at, a.updated_at, s.full_name
  from g
  left join action_items a on a.batch_module_id = g.batch_module_id
  left join staff s on s.user_id = a.updated_by
  order by g.avg_overall, g.batch_code
$$;

-- ---------------------------------------------------------------------
-- Access: only logged-in users can call these; the tables' rules still apply inside.
-- ---------------------------------------------------------------------
revoke execute on function dash_filtered(text, text, int, date, date)          from public, anon;
revoke execute on function dash_overview(text, text, int, date, date)          from public, anon;
revoke execute on function dash_response_rates(text, text, int, date, date)    from public, anon;
revoke execute on function dash_batches(text, text, int, date, date)           from public, anon;
revoke execute on function dash_pending(int)                                   from public, anon;
revoke execute on function dash_module_compare(int, text, text, int, date, date) from public, anon;
revoke execute on function dash_trainer(int, text, text, date, date)           from public, anon;
revoke execute on function dash_attention(text, text, int, date, date)         from public, anon;
grant  execute on function dash_filtered(text, text, int, date, date)          to authenticated, service_role;
grant  execute on function dash_overview(text, text, int, date, date)          to authenticated, service_role;
grant  execute on function dash_response_rates(text, text, int, date, date)    to authenticated, service_role;
grant  execute on function dash_batches(text, text, int, date, date)           to authenticated, service_role;
grant  execute on function dash_pending(int)                                   to authenticated, service_role;
grant  execute on function dash_module_compare(int, text, text, int, date, date) to authenticated, service_role;
grant  execute on function dash_trainer(int, text, text, date, date)           to authenticated, service_role;
grant  execute on function dash_attention(text, text, int, date, date)         to authenticated, service_role;

-- Live updates on the Overview page: publish new feedback rows to Supabase Realtime.
-- (Realtime also obeys the access rules: only staff receive them.)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and tablename = 'feedback_responses') then
    alter publication supabase_realtime add table feedback_responses;
  end if;
end $$;
