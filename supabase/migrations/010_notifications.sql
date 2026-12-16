-- =====================================================================
-- 010_notifications.sql  ·  In-app notifications for the team (add-on)
-- Run after 009_health.sql. Works with or without the 007/008 LMS add-on.
--
-- Privacy by design: a notification holds ONLY course / batch / module /
-- trainer names and numbers. Never a learner's name, email, phone or comment.
-- Details stay behind the staff-only pages the notification links to.
--
-- Five kinds:
--   rating_drop      a new response moves a batch-module INTO Needs attention or Critical  (instant)
--   low_response     a started batch-module is below 50% response                           (daily, once a week each)
--   action_followup  7 days after Action Taken: overall before vs since                    (daily, once each)
--   recurring_theme  the same improve-theme 3+ times on one batch-module in 7 days          (daily, once a week each)
--   data_check       a workbook import (or LMS sync) rejected rows                          (instant)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table notifications (
  notification_id  bigint generated always as identity primary key,
  kind             text not null check (kind in ('rating_drop', 'low_response', 'action_followup', 'recurring_theme', 'data_check')),
  severity         text not null check (severity in ('critical', 'attention', 'info')),
  title            text not null check (char_length(title) <= 160),
  detail           text check (char_length(detail) <= 300),
  link             text not null check (link ~ '^/(dashboard|data|status)'),   -- only staff pages
  batch_module_id  smallint references batch_modules (batch_module_id) on delete cascade,
  dedupe_key       text not null unique,                                       -- stops repeats
  created_at       timestamptz not null default now()
);
create index notifications_created_idx on notifications (created_at desc);

-- Who has read what (each person's own rows only).
create table notification_reads (
  user_id          uuid not null references auth.users (id) on delete cascade,
  notification_id  bigint not null references notifications (notification_id) on delete cascade,
  read_at          timestamptz not null default now(),
  primary key (user_id, notification_id)
);

-- Which kinds each person wants (no row = all kinds).
create table notification_settings (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  kinds       text[] not null default array['rating_drop', 'low_response', 'action_followup', 'recurring_theme', 'data_check'],
  updated_at  timestamptz not null default now(),
  check (kinds <@ array['rating_drop', 'low_response', 'action_followup', 'recurring_theme', 'data_check'])
);

-- ---------------------------------------------------------------------
-- 2. Access: staff read notifications; each person manages only their own reads/settings.
--    Nobody but the database itself (triggers, daily job) creates notifications.
-- ---------------------------------------------------------------------
alter table notifications          enable row level security;
alter table notification_reads     enable row level security;
alter table notification_settings  enable row level security;

revoke all on notifications, notification_reads, notification_settings from anon, authenticated;
grant all on notifications, notification_reads, notification_settings to service_role;
grant select on notifications to authenticated;
grant select, insert, delete on notification_reads to authenticated;
grant select, insert, update on notification_settings to authenticated;

create policy staff_read on notifications for select to authenticated using (is_staff());

create policy own_reads_select on notification_reads for select to authenticated
  using (user_id = auth.uid() and is_staff());
create policy own_reads_insert on notification_reads for insert to authenticated
  with check (user_id = auth.uid() and is_staff());
create policy own_reads_delete on notification_reads for delete to authenticated
  using (user_id = auth.uid() and is_staff());

create policy own_settings_select on notification_settings for select to authenticated
  using (user_id = auth.uid() and is_staff());
create policy own_settings_insert on notification_settings for insert to authenticated
  with check (user_id = auth.uid() and is_staff());
create policy own_settings_update on notification_settings for update to authenticated
  using (user_id = auth.uid() and is_staff()) with check (user_id = auth.uid() and is_staff());

-- ---------------------------------------------------------------------
-- 3. Helpers
-- ---------------------------------------------------------------------
-- Same bands as lib/dashboard/severity.ts (keep the two in step).
create or replace function rating_band(p_avg numeric, p_n int) returns text
language sql immutable as $$
  select case
    when p_n is null or p_n = 0 then 'none'
    when p_n < 5 then 'sample'
    when p_avg < 2.5 then 'critical'
    when p_avg < 3.0 then 'attention'
    when p_avg < 3.5 then 'watch'
    else 'good' end
$$;

-- "React · FS-OCT26" and its trainer, for titles (names only, no learner data).
create or replace function bm_label(p_bm int) returns table (label text, trainer text, trainer_id smallint)
language sql stable security definer set search_path = public as $$
  select m.name || ' · ' || bm.batch_code, t.name, t.trainer_id
  from batch_modules bm
  join modules m on m.module_id = bm.module_id
  join trainers t on t.trainer_id = bm.trainer_id
  where bm.batch_module_id = p_bm
$$;

create or replace function ist_week() returns text
language sql stable as $$ select to_char(now() at time zone 'Asia/Kolkata', 'IYYY-"W"IW') $$;

-- ---------------------------------------------------------------------
-- 4. Instant: rating drop (only when the band gets WORSE into attention/critical)
--    Historical rows from the workbook import never notify.
-- ---------------------------------------------------------------------
create or replace function notify_rating_drop() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_n int; v_avg numeric; v_prev_avg numeric;
  v_before text; v_after text; v_label text; v_trainer text;
begin
  if new.source <> 'portal' then return null; end if;

  select count(*), avg(overall) into v_n, v_avg
  from feedback_responses where batch_module_id = new.batch_module_id;
  select avg(overall) into v_prev_avg
  from feedback_responses where batch_module_id = new.batch_module_id and response_id <> new.response_id;

  v_after  := rating_band(v_avg, v_n);
  v_before := rating_band(v_prev_avg, v_n - 1);
  if v_after not in ('attention', 'critical') or v_after = v_before
     or (v_before = 'critical' and v_after = 'attention') then
    return null;   -- no change, or it improved
  end if;

  select label, trainer into v_label, v_trainer from bm_label(new.batch_module_id);
  insert into notifications (kind, severity, title, detail, link, batch_module_id, dedupe_key)
  values ('rating_drop', v_after,
          format('%s dropped to %s', v_label, to_char(round(v_avg, 2), 'FM0.00')),
          format('%s · %s responses · now %s', v_trainer, v_n,
                 case v_after when 'critical' then 'Critical' else 'Needs attention' end),
          '/dashboard/attention', new.batch_module_id,
          format('rating_drop:%s:%s:%s', new.batch_module_id, v_after, to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD')))
  on conflict (dedupe_key) do nothing;
  return null;
end $$;

create trigger feedback_rating_drop
after insert on feedback_responses
for each row execute function notify_rating_drop();

-- ---------------------------------------------------------------------
-- 5. Instant: data check (a workbook import with rejected rows)
-- ---------------------------------------------------------------------
create or replace function notify_import() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rejected > 0 then
    insert into notifications (kind, severity, title, detail, link, dedupe_key)
    values ('data_check', 'info',
            format('Workbook import: %s rows rejected', new.rejected),
            format('%s raw = %s clean + %s rejected + %s duplicates', new.raw_rows, new.accepted, new.rejected, new.duplicates),
            '/data?tab=rejected', format('import:%s', new.run_id))
    on conflict (dedupe_key) do nothing;
  end if;
  return null;
end $$;

create trigger data_quality_notify
after insert on data_quality_log
for each row execute function notify_import();

-- The LMS learner sync (007) may not be installed yet: add its trigger only if its table exists.
create or replace function notify_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rejected > 0 then
    insert into notifications (kind, severity, title, detail, link, dedupe_key)
    values ('data_check', 'info',
            format('LMS sync: %s of %s rows rejected', new.rejected, new.received),
            'Reasons are listed on the status page',
            '/status', format('sync:%s', new.sync_id))
    on conflict (dedupe_key) do nothing;
  end if;
  return null;
end $$;

do $$
begin
  if to_regclass('public.sync_log') is not null then
    execute 'create trigger sync_log_notify after insert on sync_log for each row execute function notify_sync()';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 6. Daily job: low response, action follow-ups, recurring themes, clean-up.
--    Scheduled by 011_notifications_schedule.sql (09:30 IST). Safe to run any time:
--    dedupe keys stop repeats.
-- ---------------------------------------------------------------------
create or replace function notify_daily() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_week text := ist_week();
  v_count int := 0;
  v_n int;
begin
  -- low response: at most once a week per batch-module
  insert into notifications (kind, severity, title, detail, link, batch_module_id, dedupe_key)
  select 'low_response', case when r.rate < 30 then 'critical' else 'attention' end,
         format('%s · %s at %s%% response', r.module_name, r.batch_code, to_char(r.rate, 'FM990.0')),
         format('%s of %s learners still to respond', r.learners - r.responders, r.learners),
         '/dashboard/pending?bm=' || r.batch_module_id, r.batch_module_id,
         format('low_response:%s:%s', r.batch_module_id, v_week)
  from dash_response_rates() r
  where r.rate < 50 and r.learners > 0
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- action follow-up: once, 7 days after the action
  insert into notifications (kind, severity, title, detail, link, batch_module_id, dedupe_key)
  select 'action_followup', 'info',
         format('Follow-up: %s', l.label),
         case when s.n_after = 0
              then format('No new responses since your action on %s', to_char(a.action_taken_at at time zone 'Asia/Kolkata', 'DD Mon'))
              else format('Overall %s before → %s since %s (%s new)',
                          coalesce(to_char(s.avg_before, 'FM0.00'), '—'), to_char(s.avg_after, 'FM0.00'),
                          to_char(a.action_taken_at at time zone 'Asia/Kolkata', 'DD Mon'), s.n_after) end,
         '/dashboard/attention', a.batch_module_id,
         format('followup:%s:%s', a.batch_module_id, to_char(a.action_taken_at, 'YYYYMMDDHH24MISS'))
  from action_items a
  cross join lateral bm_label(a.batch_module_id) l
  cross join lateral (
    select round(avg(overall) filter (where submitted_at <  a.action_taken_at), 2) as avg_before,
           round(avg(overall) filter (where submitted_at >= a.action_taken_at), 2) as avg_after,
           count(*) filter (where submitted_at >= a.action_taken_at)::int         as n_after
    from feedback_responses f where f.batch_module_id = a.batch_module_id) s
  where a.status = 'action_taken' and a.action_taken_at <= now() - interval '7 days'
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- recurring theme: same "improve" theme 3+ times on one batch-module in the last 7 days
  insert into notifications (kind, severity, title, detail, link, batch_module_id, dedupe_key)
  select 'recurring_theme', 'attention',
         format('%s came up %s× for %s', th.label, x.n, l.label),
         format('%s · in "What can be improved?" this week', l.trainer),
         '/dashboard/trainers?trainer=' || l.trainer_id, x.batch_module_id,
         format('theme:%s:%s:%s', x.batch_module_id, x.theme_code, v_week)
  from (
    select f.batch_module_id, ct.theme_code, count(*)::int as n
    from comment_themes ct
    join feedback_responses f on f.response_id = ct.response_id
    join themes t on t.theme_code = ct.theme_code
    where ct.field = 'improve' and not t.is_other and f.submitted_at >= now() - interval '7 days'
    group by f.batch_module_id, ct.theme_code
    having count(*) >= 3) x
  join themes th on th.theme_code = x.theme_code
  cross join lateral bm_label(x.batch_module_id) l
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_count := v_count + v_n;

  -- keep the list short: drop notifications older than 60 days
  delete from notifications where created_at < now() - interval '60 days';

  return v_count;   -- how many new notifications this run added
end $$;

-- Only the database (and the server) may run the generators.
revoke all on function notify_rating_drop(), notify_import(), notify_sync(), notify_daily() from public, anon, authenticated;
grant execute on function notify_daily() to service_role;
revoke all on function bm_label(int) from public, anon, authenticated;

-- Live: new notifications reach open dashboards instantly (same channel as feedback).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    execute 'alter publication supabase_realtime add table notifications';
  end if;
end $$;
