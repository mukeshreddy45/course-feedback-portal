-- =====================================================================
-- 002_security.sql  ·  Who can see and change what
-- Run after 001_schema.sql.
--
-- Two locks on every table:
--   1. GRANTs   : which API roles may touch the table at all
--   2. RLS rules: which rows they may see, and only if they are listed staff
--
-- Roles in Supabase:
--   anon          = anyone on the internet (no login)          -> gets NOTHING
--   authenticated = someone logged in                          -> only if on the staff list
--   service_role  = our own server (secret key, never in the browser) -> full access
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Staff allowlist: only these logged-in accounts count as employees
-- ---------------------------------------------------------------------
create table staff (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null,
  added_at   timestamptz not null default now()
);

-- True only when the person calling is logged in AND on the staff list.
-- SECURITY DEFINER lets it read the staff table without opening that table up.
create function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid());
$$;

revoke execute on function is_staff()                from public, anon;
grant  execute on function is_staff()                to authenticated, service_role;
revoke execute on function log_action_item_change()  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Turn RLS on for every table (no rule = nobody gets in)
-- ---------------------------------------------------------------------
alter table batches             enable row level security;
alter table learners            enable row level security;
alter table trainers            enable row level security;
alter table modules             enable row level security;
alter table module_aliases      enable row level security;
alter table batch_modules       enable row level security;
alter table raw_feedback        enable row level security;
alter table feedback_responses  enable row level security;
alter table rejected_responses  enable row level security;
alter table action_items        enable row level security;
alter table action_item_history enable row level security;
alter table data_quality_log    enable row level security;
alter table staff               enable row level security;

-- ---------------------------------------------------------------------
-- 3. GRANTs: start from zero, then open exactly what is needed
-- ---------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Our server (secret key) does the imports and saves learner submissions.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Logged-in staff: read everything ...
grant select on all tables in schema public to authenticated;
-- ... and record actions on the Needs Attention page. No deletes anywhere.
grant insert, update on action_items to authenticated;

-- ---------------------------------------------------------------------
-- 4. RLS rules
-- ---------------------------------------------------------------------
-- Staff can read every table.
create policy staff_read on batches             for select to authenticated using (is_staff());
create policy staff_read on learners            for select to authenticated using (is_staff());
create policy staff_read on trainers            for select to authenticated using (is_staff());
create policy staff_read on modules             for select to authenticated using (is_staff());
create policy staff_read on module_aliases      for select to authenticated using (is_staff());
create policy staff_read on batch_modules       for select to authenticated using (is_staff());
create policy staff_read on raw_feedback        for select to authenticated using (is_staff());
create policy staff_read on feedback_responses  for select to authenticated using (is_staff());
create policy staff_read on rejected_responses  for select to authenticated using (is_staff());
create policy staff_read on action_items        for select to authenticated using (is_staff());
create policy staff_read on action_item_history for select to authenticated using (is_staff());
create policy staff_read on data_quality_log    for select to authenticated using (is_staff());
create policy staff_read on staff               for select to authenticated using (is_staff());

-- Staff can mark an item "action taken" or edit its note, always in their own name.
create policy staff_insert_action on action_items for insert to authenticated
  with check (is_staff() and updated_by = auth.uid());
create policy staff_update_action on action_items for update to authenticated
  using (is_staff())
  with check (is_staff() and updated_by = auth.uid());

-- action_item_history has no insert/update rule: only the trigger writes to it.
