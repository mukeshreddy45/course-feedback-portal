// Dashboard 6: Needs attention. Every batch-module whose average overall rating is
// below 3, with its comments and an "Action taken" option that saves a note.
import type { Metadata } from "next";
import { supabaseSession } from "@/lib/supabase/session";
import { describeFilters, flatParams, loadFilterOptions, parseFilters, rpcArgs, type SearchParams } from "@/lib/dashboard/filters";
import FilterBar from "@/components/dashboard/FilterBar";
import ActionPanel from "@/components/dashboard/ActionPanel";
import { Badge, Empty, ErrorBox, PageHeader, Rating, SmallSample } from "@/components/dashboard/ui";

export const metadata: Metadata = { title: "Needs attention · Echo" };

type Item = {
  batch_module_id: number; course: string; batch_code: string; module_name: string; trainer_name: string;
  avg_overall: number; responses: number;
  comments: { learner_name: string; overall: number; liked: string | null; improve: string | null; submitted_at: string }[];
  action_status: string | null; action_note: string | null; action_taken_at: string | null;
  action_updated_at: string | null; action_updated_by: string | null;
};

export default async function AttentionPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const sb = await supabaseSession();
  const [options, res] = await Promise.all([loadFilterOptions(sb), sb.rpc("dash_attention", rpcArgs(filters))]);
  const items = (res.data ?? []) as Item[];
  const open = items.filter((i) => i.action_status !== "action_taken").length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Needs"
        accent="attention"
        description={`Batch-modules with an average overall rating below 3 · ${describeFilters(filters, options)}`}
        right={items.length ? <Badge tone={open ? "danger" : "ok"}>{open ? `${open} open of ${items.length}` : "All actioned"}</Badge> : null}
      />
      <FilterBar options={options} current={flatParams(sp)} />
      {res.error && <ErrorBox message={res.error.message} />}
      {!res.error && items.length === 0 && <Empty title="Nothing below 3 for these filters 🎉">Every batch-module averages 3 or more.</Empty>}

      <div className="grid gap-4 xl:grid-cols-2">
        {items.map((i) => {
          const comments = i.comments.filter((c) => c.improve || c.liked);
          return (
            <article
              key={i.batch_module_id}
              className={`flex flex-col gap-4 rounded-[20px] border border-line border-l-4 bg-surface p-5 ${
                i.action_status === "action_taken" ? "border-l-ok" : "border-l-danger"
              }`}
            >
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="micro">{i.course}</p>
                  <h2 className="mt-1 text-lg font-semibold">
                    {i.module_name} <span className="font-mono text-base font-normal text-muted">· {i.batch_code}</span>
                  </h2>
                  <p className="text-sm text-muted">Trainer: {i.trainer_name}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-3xl tabular-nums"><Rating value={i.avg_overall} /></p>
                  <p className="text-xs text-subtle">
                    avg overall · {i.responses} responses<SmallSample n={i.responses} />
                  </p>
                </div>
              </header>

              <details className="group rounded-2xl border border-line">
                <summary className="flex cursor-pointer items-center justify-between px-3 py-2 text-sm">
                  <span>Learner comments ({comments.length})</span>
                  <span className="text-xs text-subtle group-open:hidden">Show</span>
                  <span className="hidden text-xs text-subtle group-open:inline">Hide</span>
                </summary>
                <ul className="max-h-72 divide-y divide-line overflow-y-auto border-t border-line">
                  {comments.map((c, idx) => (
                    <li key={idx} className="px-3 py-2 text-sm">
                      <p className="text-xs text-subtle">
                        {c.learner_name} · overall <Rating value={c.overall} />
                      </p>
                      {c.improve && <p className="mt-0.5"><span className="mr-1.5 text-warn">Improve</span>{c.improve}</p>}
                      {c.liked && <p className="mt-0.5"><span className="mr-1.5 text-ok">Liked</span>{c.liked}</p>}
                    </li>
                  ))}
                </ul>
              </details>

              <ActionPanel
                batchModuleId={i.batch_module_id}
                status={i.action_status}
                note={i.action_note}
                takenAt={i.action_taken_at}
                updatedBy={i.action_updated_by}
                updatedAt={i.action_updated_at}
              />
            </article>
          );
        })}
      </div>
    </div>
  );
}
