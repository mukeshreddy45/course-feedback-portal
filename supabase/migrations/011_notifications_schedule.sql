-- =====================================================================
-- 011_notifications_schedule.sql  ·  Run the daily notification job at 09:30 IST (add-on)
-- Run after 010_notifications.sql.
--
-- Uses Supabase's built-in scheduler (pg_cron, free plan). If this file says the
-- extension is not available, first turn on "pg_cron" in Supabase → Database →
-- Extensions, then run this file again.
-- =====================================================================

create extension if not exists pg_cron;

-- 04:00 UTC = 09:30 IST, every day. Re-running this file just updates the same job.
select cron.schedule('echo-notify-daily', '0 4 * * *', $$select public.notify_daily()$$);

-- To check:  select jobname, schedule, active from cron.job;
-- To stop:   select cron.unschedule('echo-notify-daily');
