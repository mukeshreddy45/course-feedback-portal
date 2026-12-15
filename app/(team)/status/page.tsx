// System status: proves the live database connection and that the public is locked out.
// Shows table names and row counts only: no personal data.
import type { Metadata } from "next";
import { isSupabaseConfigured, supabaseAdmin, supabasePublic } from "@/lib/supabase/server";

export const dynamic = "force-dynamic"; // always read live, never cache
export const metadata: Metadata = {
  title: "System status · Echo",
  robots: { index: false, follow: false },
};

type Count = { table_name: string; row_count: number };
type ImportRun = { run_at: string; raw_rows: number; accepted: number; rejected: number; duplicates: number };
type SyncRun = { run_at: string; received: number; created: number; updated: number; rejected: number };

const GROUPS: { title: string; tables: string[] }[] = [
  { title: "Reference data", tables: ["batches", "learners", "trainers", "modules", "module_aliases", "batch_modules"] },
  { title: "Feedback", tables: ["raw_feedback", "feedback_responses", "rejected_responses"] },
  { title: "Team work", tables: ["action_items", "action_item_history", "data_quality_log", "staff"] },
  { title: "Comment themes (AI)", tables: ["themes", "theme_examples", "comment_themes"] },
  { title: "LMS integration", tables: ["sync_log"] },
];

async function loadStatus() {
  if (!isSupabaseConfigured()) return { state: "not-configured" as const };

  const { data, error } = await supabaseAdmin()
    .from("table_counts")
    .select("table_name,row_count");
  if (error) return { state: "error" as const, message: error.message };

  const { data: runs } = await supabaseAdmin()
    .from("data_quality_log")
    .select("run_at,raw_rows,accepted,rejected,duplicates")
    .order("run_id", { ascending: false })
    .limit(1);
  const lastImport = ((runs ?? [])[0] ?? null) as ImportRun | null;

  const { data: syncs } = await supabaseAdmin()
    .from("sync_log")
    .select("source,run_at,received,created,updated,rejected")
    .order("sync_id", { ascending: false })
    .limit(200);
  const runs2 = (syncs ?? []) as (SyncRun & { source: string })[];
  const lastSync = runs2.find((r) => r.source === "enrolment-api") ?? null;
  const lastProgramme = runs2.find((r) => r.source === "programme-api") ?? null;

  // Try to read learners with the PUBLIC key. Success here would be a leak.
  const pub = await supabasePublic().from("learners").select("learner_id").limit(1);
  const publicBlocked = Boolean(pub.error) || (pub.data?.length ?? 0) === 0;

  return { state: "ok" as const, counts: (data ?? []) as Count[], publicBlocked, lastImport, lastSync, lastProgramme };
}

function Pill({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.1em] ${
        ok ? "bg-ok/15 text-ok" : "bg-danger/15 text-danger"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-ok" : "bg-danger"}`} />
      {children}
    </span>
  );
}

export default async function StatusPage() {
  const s = await loadStatus();
  const byName = new Map(s.state === "ok" ? s.counts.map((c) => [c.table_name, Number(c.row_count)]) : []);

  return (
    <div className="flex flex-col">
      <div>
        <p className="micro">System status</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          Database <span className="font-serif font-normal italic text-brand-ink">health</span>
        </h1>

        <div className="mt-5 flex flex-wrap gap-2">
          <Pill ok={s.state === "ok"}>
            {s.state === "ok" ? "Connected" : s.state === "not-configured" ? "Keys not set" : "Connection error"}
          </Pill>
          {s.state === "ok" && (
            <Pill ok={s.publicBlocked}>{s.publicBlocked ? "Public access blocked" : "Public can read data!"}</Pill>
          )}
        </div>

        {s.state === "not-configured" && (
          <p className="mt-6 max-w-xl text-sm text-muted">
            The Supabase environment variables are not set in Vercel yet. Add the three names from
            <code className="mx-1 rounded bg-surface-2 px-1.5 py-0.5 font-mono text-xs">.env.example</code>
            and redeploy.
          </p>
        )}
        {s.state === "error" && (
          <p className="mt-6 max-w-xl rounded-xl border border-danger/40 bg-danger/10 p-4 font-mono text-xs text-danger">
            {s.message}
          </p>
        )}

        {s.state === "ok" && (
          <section className="mt-6 rounded-[20px] border border-line bg-surface p-5">
            <h2 className="micro">Last workbook import</h2>
            {s.lastImport ? (
              <p className="mt-3 font-mono text-sm tabular-nums">
                {s.lastImport.raw_rows} raw ={" "}
                <span className="text-ok">{s.lastImport.accepted} clean</span> +{" "}
                <span className="text-danger">{s.lastImport.rejected} rejected</span> +{" "}
                <span className="text-warn">{s.lastImport.duplicates} duplicates</span>
                <span className="ml-3 text-subtle">
                  {new Date(s.lastImport.run_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST
                </span>
              </p>
            ) : (
              <p className="mt-3 text-sm text-muted">Not imported yet. Run scripts/import_workbook.py.</p>
            )}
          </section>
        )}

        {s.state === "ok" && (
          <section className="mt-4 rounded-[20px] border border-line bg-surface p-5">
            <h2 className="micro">LMS integration (add-on)</h2>
            <SyncLine label="Learners" run={s.lastSync} unit="learners" empty="No learner sync yet (POST /api/integrations/learners)." />
            <SyncLine label="Programme" run={s.lastProgramme} unit="batches" empty="No programme sync yet (POST /api/integrations/programme)." />
          </section>
        )}

        {s.state === "ok" && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {GROUPS.map((g) => (
              <section key={g.title} className="rounded-[20px] border border-line bg-surface p-5">
                <h2 className="micro">{g.title}</h2>
                <ul className="mt-3 divide-y divide-line">
                  {g.tables.map((t) => (
                    <li key={t} className="flex items-center justify-between py-2 text-sm">
                      <span className="font-mono text-[13px] text-muted">{t}</span>
                      <span className="font-mono tabular-nums">{byName.get(t) ?? "—"}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SyncLine({ label, run, unit, empty }: { label: string; run: SyncRun | null; unit: string; empty: string }) {
  return (
    <p className="mt-3 text-sm">
      <span className="mr-2 font-medium">{label}:</span>
      {run ? (
        <span className="font-mono tabular-nums">
          {run.received} {unit} = <span className="text-ok">{run.created} created</span> +{" "}
          <span className="text-info">{run.updated} updated</span> + <span className="text-danger">{run.rejected} rejected</span>
          <span className="ml-3 text-subtle">
            {new Date(run.run_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST
          </span>
        </span>
      ) : (
        <span className="text-muted">{empty}</span>
      )}
    </p>
  );
}
