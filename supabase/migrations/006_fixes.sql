-- =====================================================================
-- 006_fixes.sql  ·  Fixes found in testing
-- Run after 005_dashboards.sql.
-- =====================================================================

-- /data and /status count rows in theme_examples (via the table_counts view),
-- so logged-in staff need read access to it like every other table.
grant select on theme_examples to authenticated;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'theme_examples' and policyname = 'staff_read') then
    create policy staff_read on theme_examples for select to authenticated using (is_staff());
  end if;
end $$;
