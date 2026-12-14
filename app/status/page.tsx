// System status: proves the live database connection and that the public is locked out.
// Shows table names and row counts only: no personal data.
import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { isSupabaseConfigured, supabaseAdmin, supabasePublic } from "@/lib/supabase/server";

export const dynamic = "force-dynamic"; // always read live, never cache
export const metadata: Metadata = {
  title: "System status · Echo",
  robots: { index: false, follow: false },
};

type Count = { table_name: string; row_count: number };

const GROUPS: { title: string; tables: string[] }[] = [
  { title: "Reference data", tables: ["batches", "learners", "trainers", "modules", "module_aliases", "batch_modules"] },
  { title: "Feedback", tables: ["raw_feedback", "feedback_responses", "rejected_responses"] },
  { title: "Team work", tables: ["action_items", "action_item_history", "data_quality_log", "staff"] },
];

async function loadStatus() {
  if (!isSupabaseConfigured()) return { state: "not-configured" as const };

  const { data, error } = await supabaseAdmin()
    .from("table_counts")
    .select("table_name,row_count");
  if (error) return { state: "error" as const, message: error.message };

  // Try to read learners with the PUBLIC key. Success here would be a leak.
  const pub = await supabasePublic().from("learners").select("learner_id").limit(1);
  const publicBlocked = Boolean(pub.error) || (pub.data?.length ?? 0) === 0;

  return { state: "ok" as const, counts: (data ?? []) as Count[], publicBlocked };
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
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col gap-8 px-5 py-5 sm:px-8">
      <SiteHeader />

      <main className="flex-1">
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
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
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
      </main>

      <SiteFooter />
    </div>
  );
}
