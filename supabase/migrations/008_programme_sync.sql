-- =====================================================================
-- 008_programme_sync.sql  ·  Keep batches and modules in step with the LMS (add-on)
-- Run after 007_learner_sync.sql.
--
-- What it adds:
--   1. Programme details on batch_modules: order, start/end dates, shown/hidden.
--   2. The trainer is saved on every response, so a later trainer change
--      never moves old feedback to the new trainer.
--   3. apply_programme_batch(): applies one batch's full module plan in one
--      transaction (all or nothing). Only the server (service_role) can run it.
--   4. Modules that have not started yet are left out of the response rates,
--      so they are not flagged as "Low Response".
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Programme details. Existing rows keep working exactly as before:
--    no order, no dates, shown.
-- ---------------------------------------------------------------------
alter table batch_modules
  add column position  smallint check (position between 1 and 999),
  add column starts_on date,
  add column ends_on   date,
  add column active    boolean not null default true,   -- false = removed from the programme but kept for its feedback
  add constraint batch_modules_dates_chk check (ends_on is null or starts_on is null or ends_on >= starts_on);

-- ---------------------------------------------------------------------
-- 2. Trainer saved on each response (filled automatically on insert)
-- ---------------------------------------------------------------------
alter table feedback_responses add column trainer_id smallint references trainers (trainer_id);

update feedback_responses fr
set trainer_id = bm.trainer_id
from batch_modules bm
where bm.batch_module_id = fr.batch_module_id and fr.trainer_id is null;

create or replace function set_response_trainer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.trainer_id is null then
    select bm.trainer_id into new.trainer_id from batch_modules bm where bm.batch_module_id = new.batch_module_id;
  end if;
  return new;
end $$;
revoke all on function set_response_trainer() from public, anon, authenticated;

create trigger feedback_responses_trainer
before insert on feedback_responses
for each row execute function set_response_trainer();

alter table feedback_responses alter column trainer_id set not null;
create index feedback_trainer_idx on feedback_responses (trainer_id);

-- Every dashboard reads this view: the trainer now comes from the response itself.
-- (Same columns in the same order, so the dashboard functions keep working.)
create or replace view feedback_enriched
with (security_invoker = true) as
select
  fr.response_id,
  fr.submitted_at,
  (fr.submitted_at at time zone 'Asia/Kolkata')::date                    as submitted_date_ist,
  date_trunc('week', fr.submitted_at at time zone 'Asia/Kolkata')::date as week_start_ist,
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
join trainers      t  on t.trainer_id       = fr.trainer_id;

-- ---------------------------------------------------------------------
-- 3. Apply one batch's plan. Input (already validated by the API):
--    { "batch_code": "DS-JAN27", "course": "Data Science", "start_date": "2027-01-11",
--      "modules": [ { "module": "Python Basics", "trainer": "Ananya Rao",
--                     "position": 1, "starts_on": "2027-01-11", "ends_on": "2027-01-24" } ] }
--    The list is the batch's COMPLETE plan: modules missing from it are removed
--    (or hidden, when they already have feedback or an action note).
-- ---------------------------------------------------------------------
create or replace function apply_programme_batch(p jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_batch   text := p->>'batch_code';
  v_course  text := p->>'course';
  v_start   date := (p->>'start_date')::date;
  v_old     batches%rowtype;
  v_status  text := 'unchanged';
  v_changes text[] := '{}';
  v_keep    smallint[] := '{}';
  m         jsonb;
  v_name    text;
  v_key     text;
  v_module  smallint;
  v_trainer smallint;
  v_tname   text;
  v_pos     smallint;
  v_from    date;
  v_to      date;
  v_bm      batch_modules%rowtype;
  v_n       int;
begin
  -- Batch
  select * into v_old from batches where batch_code = v_batch;
  if not found then
    insert into batches (batch_code, course, start_date) values (v_batch, v_course, v_start);
    v_status := 'created';
  elsif v_old.course <> v_course then
    return jsonb_build_object('batch_code', v_batch, 'status', 'rejected',
      'reason', format('Batch %s belongs to %s: the course of an existing batch cannot change', v_batch, v_old.course));
  elsif v_old.start_date <> v_start then
    update batches set start_date = v_start where batch_code = v_batch;
    v_changes := v_changes || format('Start date %s → %s', v_old.start_date, v_start);
  end if;

  -- Modules in the plan
  for m in select value from jsonb_array_elements(p->'modules') loop
    v_name  := m->>'module';
    v_key   := regexp_replace(lower(v_name), '[^a-z0-9]', '', 'g');
    v_pos   := nullif(m->>'position', '')::smallint;
    v_from  := nullif(m->>'starts_on', '')::date;
    v_to    := nullif(m->>'ends_on', '')::date;

    -- Module: known spelling → existing module; otherwise a new module
    select a.module_id into v_module from module_aliases a where a.alias_key = v_key;
    if not found then
      insert into modules (name) values (v_name)
      on conflict (name) do update set name = excluded.name
      returning module_id into v_module;
      insert into module_aliases (alias_key, module_id, note)
      values (v_key, v_module, 'Added by the programme sync') on conflict (alias_key) do nothing;
      v_changes := v_changes || format('New module %s', v_name);
    end if;
    select name into v_name from modules where module_id = v_module;   -- official spelling

    -- Trainer: same name (any letter case) → existing trainer; otherwise a new trainer
    select t.trainer_id, t.name into v_trainer, v_tname from trainers t where lower(t.name) = lower(m->>'trainer');
    if not found then
      insert into trainers (name) values (m->>'trainer') returning trainer_id, name into v_trainer, v_tname;
      v_changes := v_changes || format('New trainer %s', v_tname);
    end if;

    select * into v_bm from batch_modules where batch_code = v_batch and module_id = v_module;
    if not found then
      insert into batch_modules (batch_code, module_id, trainer_id, position, starts_on, ends_on, active)
      values (v_batch, v_module, v_trainer, v_pos, v_from, v_to, true)
      returning * into v_bm;
      if v_status <> 'created' then v_changes := v_changes || format('Added %s (%s)', v_name, v_tname); end if;
    else
      if v_bm.trainer_id <> v_trainer then
        v_changes := v_changes || format('%s: trainer %s → %s (earlier feedback stays with %s)',
          v_name, (select name from trainers where trainer_id = v_bm.trainer_id), v_tname,
          (select name from trainers where trainer_id = v_bm.trainer_id));
      end if;
      if v_bm.position is distinct from v_pos or v_bm.starts_on is distinct from v_from or v_bm.ends_on is distinct from v_to then
        v_changes := v_changes || format('%s: order or dates updated', v_name);
      end if;
      if not v_bm.active then
        v_changes := v_changes || format('%s: back in the programme', v_name);
      end if;
      update batch_modules
      set trainer_id = v_trainer, position = v_pos, starts_on = v_from, ends_on = v_to, active = true
      where batch_module_id = v_bm.batch_module_id;
    end if;
    v_keep := v_keep || v_bm.batch_module_id;
  end loop;

  -- Modules no longer in the plan
  for v_bm in
    select * from batch_modules where batch_code = v_batch and not (batch_module_id = any (v_keep))
  loop
    select name into v_name from modules where module_id = v_bm.module_id;
    select count(*) into v_n from feedback_responses where batch_module_id = v_bm.batch_module_id;
    if v_n > 0 or exists (select 1 from action_items where batch_module_id = v_bm.batch_module_id) then
      if v_bm.active then
        update batch_modules set active = false where batch_module_id = v_bm.batch_module_id;
        v_changes := v_changes || format('%s: hidden from the form (kept for its %s responses)', v_name, v_n);
      end if;
    else
      delete from batch_modules where batch_module_id = v_bm.batch_module_id;
      v_changes := v_changes || format('%s: removed (no feedback yet)', v_name);
    end if;
  end loop;

  if v_status = 'unchanged' and cardinality(v_changes) > 0 then v_status := 'updated'; end if;
  return jsonb_build_object('batch_code', v_batch, 'status', v_status, 'changes', to_jsonb(v_changes));
end $$;

revoke all on function apply_programme_batch(jsonb) from public, anon, authenticated;
grant execute on function apply_programme_batch(jsonb) to service_role;

-- ---------------------------------------------------------------------
-- 4. Response rates: only modules that have started (or have no date)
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
      and (bm.starts_on is null or bm.starts_on <= (now() at time zone 'Asia/Kolkata')::date)
  ) x
  order by x.batch_code, x.module_name
$$;
