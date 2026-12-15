// /data: read-only view of the cleaned data, the rejected records (original values
// + reasons) and the removed duplicates. This is the "database access" deliverable.
import type { Metadata } from "next";
import Link from "next/link";
import { supabaseSession } from "@/lib/supabase/session";
import { flatParams, type SearchParams } from "@/lib/dashboard/filters";
import { Card, ErrorBox, PageHeader, Rating, TableWrap, Td, Th } from "@/components/dashboard/ui";

export const metadata: Metadata = { title: "Data · Echo" };

const TABS = [
  { key: "clean", label: "Clean responses" },
  { key: "rejected", label: "Rejected" },
  { key: "duplicates", label: "Duplicates removed" },
] as const;

type CleanRow = {
  response_id: number; submitted_at: string; source: string; learner_id: string; learner_name: string; learner_email: string;
  batch_code: string; course: string; module_name: string; trainer_name: string;
  teaching: number; content: number; pace: number; overall: number; liked: string | null; improve: string | null;
};
type RawRow = {
  raw_id: number; timestamp_raw: string | null; email_raw: string | null; module_raw: string | null;
  teaching_raw: string | null; content_raw: string | null; pace_raw: string | null; overall_raw: string | null;
};

export default async function DataPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const current = flatParams(sp);
  const tab = TABS.some((t) => t.key === current.tab) ? current.tab : "clean";
  const q = (current.q ?? "").toLowerCase();
  const sb = await supabaseSession();

  const [counts, clean, rejected, dups, log] = await Promise.all([
    sb.from("table_counts").select("table_name,row_count"),
    tab === "clean"
      ? sb.from("feedback_enriched").select("*").order("submitted_at", { ascending: false }).limit(2000)
      : Promise.resolve({ data: null, error: null }),
    tab === "rejected"
      ? sb.from("rejected_responses").select("raw_id,timestamp_raw,email_raw,module_raw,teaching_raw,content_raw,pace_raw,overall_raw,reasons").order("raw_id")
      : Promise.resolve({ data: null, error: null }),
    tab === "duplicates"
      ? sb.from("raw_feedback").select("raw_id,timestamp_raw,email_raw,module_raw,teaching_raw,content_raw,pace_raw,overall_raw,status_reason").eq("status", "duplicate").order("raw_id")
      : Promise.resolve({ data: null, error: null }),
    sb.from("data_quality_log").select("raw_rows,accepted,rejected,duplicates,run_at").order("run_id", { ascending: false }).limit(1),
  ]);

  const n = new Map(((counts.data ?? []) as { table_name: string; row_count: number }[]).map((c) => [c.table_name, Number(c.row_count)]));
  const last = ((log.data ?? []) as { raw_rows: number; accepted: number; rejected: number; duplicates: number; run_at: string }[])[0];
  const error = counts.error ?? clean.error ?? rejected.error ?? dups.error;

  const match = (...vals: (string | null | undefined)[]) => !q || vals.some((v) => (v ?? "").toLowerCase().includes(q));
  const cleanRows = ((clean.data ?? []) as CleanRow[]).filter((r) => match(r.learner_name, r.learner_email, r.batch_code, r.module_name, r.trainer_name));
  const rejectedRows = ((rejected.data ?? []) as (RawRow & { reasons: string[] })[]).filter((r) => match(r.email_raw, r.module_raw, r.reasons.join(" ")));
  const dupRows = ((dups.data ?? []) as (RawRow & { status_reason: string | null })[]).filter((r) => match(r.email_raw, r.module_raw));

  const tabCount: Record<string, number | undefined> = {
    clean: n.get("feedback_responses"),
    rejected: n.get("rejected_responses"),
    duplicates: last?.duplicates,
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Data" accent="tables" description="Read-only view of what the cleaning produced. Dashboards use the clean table only." />

      {error && <ErrorBox message={error.message} />}

      {last && (
        <Card title="Reconciliation">
          <p className="font-mono text-sm tabular-nums">
            {last.raw_rows} rows in the workbook = <span className="text-ok">{last.accepted} clean</span> +{" "}
            <span className="text-danger">{last.rejected} rejected</span> + <span className="text-warn">{last.duplicates} duplicates</span>
            <span className="ml-2 text-subtle">· plus {Math.max(0, (n.get("feedback_responses") ?? 0) - last.accepted)} new responses from the portal</span>
          </p>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-line bg-surface p-1" role="tablist">
          {TABS.map((t) => (
            <Link
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              href={`/data?tab=${t.key}`}
              className={`rounded-full px-3.5 py-1.5 text-sm ${tab === t.key ? "bg-cta font-semibold text-cta-ink" : "text-muted hover:text-ink"}`}
            >
              {t.label} <span className="font-mono text-xs opacity-70">{tabCount[t.key] ?? ""}</span>
            </Link>
          ))}
        </div>
        <form action="/data" className="flex items-center gap-2">
          <input type="hidden" name="tab" value={tab} />
          <input
            name="q"
            defaultValue={current.q ?? ""}
            placeholder="Search email, module, batch…"
            className="h-10 w-64 rounded-full border border-line bg-surface px-4 text-sm outline-none focus:border-brand"
          />
        </form>
      </div>

      {tab === "clean" && (n.get("feedback_responses") ?? 0) > ((clean.data ?? []) as unknown[]).length && (
        <p className="text-xs text-warn">
          Showing the latest {((clean.data ?? []) as unknown[]).length} of {n.get("feedback_responses")} responses. Use the search box or Supabase for older rows.
        </p>
      )}
      {tab === "clean" && (
        <TableWrap>
          <thead>
            <tr><Th>Submitted (IST)</Th><Th>Learner</Th><Th>Batch · course</Th><Th>Module · trainer</Th><Th right>T</Th><Th right>C</Th><Th right>P</Th><Th right>O</Th><Th>Comments</Th><Th>Source</Th></tr>
          </thead>
          <tbody>
            {cleanRows.map((r) => (
              <tr key={r.response_id}>
                <Td mono>{new Date(r.submitted_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" })}</Td>
                <Td><span className="font-medium">{r.learner_name}</span><span className="block text-xs text-subtle">{r.learner_email}</span></Td>
                <Td><span className="font-mono">{r.batch_code}</span><span className="block text-xs text-subtle">{r.course}</span></Td>
                <Td>{r.module_name}<span className="block text-xs text-subtle">{r.trainer_name}</span></Td>
                <Td right><Rating value={r.teaching} /></Td>
                <Td right><Rating value={r.content} /></Td>
                <Td right><Rating value={r.pace} /></Td>
                <Td right><Rating value={r.overall} /></Td>
                <Td><span className="line-clamp-2 max-w-[260px] text-xs text-muted">{[r.liked, r.improve].filter(Boolean).join(" · ") || "—"}</span></Td>
                <Td><span className={`text-xs ${r.source === "portal" ? "text-brand-ink" : "text-subtle"}`}>{r.source}</span></Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      {tab === "rejected" && (
        <TableWrap>
          <thead>
            <tr><Th>Excel row</Th><Th>Timestamp (original)</Th><Th>Email (original)</Th><Th>Module (original)</Th><Th>T · C · P · O (original)</Th><Th>Reasons</Th></tr>
          </thead>
          <tbody>
            {rejectedRows.map((r) => (
              <tr key={r.raw_id}>
                <Td mono>{r.raw_id}</Td>
                <Td mono>{r.timestamp_raw ?? "∅"}</Td>
                <Td><span className="break-all font-mono text-xs">{r.email_raw === null ? "∅ (blank)" : JSON.stringify(r.email_raw)}</span></Td>
                <Td>{r.module_raw ?? "∅"}</Td>
                <Td mono>{[r.teaching_raw, r.content_raw, r.pace_raw, r.overall_raw].map((v) => v ?? "∅").join(" · ")}</Td>
                <Td>
                  <ul className="flex flex-col gap-1">
                    {r.reasons.map((x) => (
                      <li key={x} className="text-xs text-danger">{x}</li>
                    ))}
                  </ul>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      {tab === "duplicates" && (
        <TableWrap>
          <thead>
            <tr><Th>Excel row</Th><Th>Timestamp</Th><Th>Email</Th><Th>Module</Th><Th>T · C · P · O</Th><Th>Why removed</Th></tr>
          </thead>
          <tbody>
            {dupRows.map((r) => (
              <tr key={r.raw_id}>
                <Td mono>{r.raw_id}</Td>
                <Td mono>{r.timestamp_raw}</Td>
                <Td><span className="break-all text-xs">{r.email_raw}</span></Td>
                <Td>{r.module_raw}</Td>
                <Td mono>{[r.teaching_raw, r.content_raw, r.pace_raw, r.overall_raw].map((v) => v ?? "∅").join(" · ")}</Td>
                <Td><span className="text-xs text-warn">{r.status_reason}</span></Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
}
