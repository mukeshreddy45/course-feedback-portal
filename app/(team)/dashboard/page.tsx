// Dashboard 1: Overview. Totals, the four average ratings, rejected records
// and the week-by-week average overall rating, plus the Programme health panel
// (severity bands). Updates live when new feedback arrives.
import type { Metadata } from "next";
import { supabaseSession } from "@/lib/supabase/session";
import { describeFilters, flatParams, loadFilterOptions, parseFilters, rpcArgs, type SearchParams } from "@/lib/dashboard/filters";
import FilterBar from "@/components/dashboard/FilterBar";
import { WeeklyChart } from "@/components/dashboard/charts";
import HealthPanel from "@/components/dashboard/HealthPanel";
import type { HealthRow } from "@/lib/dashboard/severity";
import { Card, Empty, ErrorBox, Kpi, PageHeader, fmt, ratingTone } from "@/components/dashboard/ui";

export const metadata: Metadata = { title: "Overview · Echo" };

type Overview = {
  responses: number;
  learners: number;
  teaching: number | null;
  content: number | null;
  pace: number | null;
  overall: number | null;
  rejected: number;
  last_import: { raw: number; accepted: number; rejected: number; duplicates: number; run_at: string } | null;
  weekly: { week_start: string; avg_overall: number; responses: number }[];
};

export default async function OverviewPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const sb = await supabaseSession();
  const [options, res, healthRes] = await Promise.all([
    loadFilterOptions(sb),
    sb.rpc("dash_overview", rpcArgs(filters)),
    sb.rpc("dash_health", rpcArgs(filters)),
  ]);
  const o = res.data as Overview | null;
  const health = (healthRes.data ?? []) as HealthRow[];
  const current = flatParams(sp);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Feedback" accent="overview" description={describeFilters(filters, options)} />
      <FilterBar options={options} current={current} />

      {res.error && <ErrorBox message={res.error.message} />}
      {o && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi label="Responses" value={String(o.responses)} hint={`${o.learners} learners`} />
            <Kpi label="Teaching" value={fmt(o.teaching)} tone={ratingTone(o.teaching)} hint="avg of 5" />
            <Kpi label="Content" value={fmt(o.content)} tone={ratingTone(o.content)} hint="avg of 5" />
            <Kpi label="Pace" value={fmt(o.pace)} tone={ratingTone(o.pace)} hint="avg of 5" />
            <Kpi label="Overall" value={fmt(o.overall)} tone={ratingTone(o.overall)} hint="avg of 5" />
            <Kpi label="Rejected records" value={String(o.rejected)} hint="all data · not filtered" />
          </div>

          {healthRes.error ? <ErrorBox message={healthRes.error.message} /> : <HealthPanel rows={health} current={current} />}

          <Card title="Week-by-week average overall rating" right={<span className="text-xs text-subtle">Weeks start Monday (IST)</span>}>
            {o.weekly.length ? <WeeklyChart data={o.weekly} /> : <Empty title="No responses for these filters" />}
          </Card>

          {o.last_import && (
            <Card title="Data health">
              <p className="font-mono text-sm tabular-nums">
                {o.last_import.raw} raw rows = <span className="text-ok">{o.last_import.accepted} clean</span> +{" "}
                <span className="text-danger">{o.last_import.rejected} rejected</span> +{" "}
                <span className="text-warn">{o.last_import.duplicates} duplicates</span>
              </p>
              <p className="mt-1 text-xs text-subtle">
                From the last workbook import ·{" "}
                {new Date(o.last_import.run_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST.
                Dashboards use clean data only; new portal responses are added live.
              </p>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
