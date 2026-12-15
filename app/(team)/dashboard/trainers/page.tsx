// Dashboard 5: Trainer profile. Averages, trend over time, breakdowns by batch and
// module, and every written comment. Uses the correct batch-module-trainer assignment,
// so a trainer only gets the feedback for modules they actually taught.
import type { Metadata } from "next";
import { supabaseSession } from "@/lib/supabase/session";
import { flatParams, loadFilterOptions, parseFilters, rpcArgs, type SearchParams } from "@/lib/dashboard/filters";
import FilterBar from "@/components/dashboard/FilterBar";
import { ParamPicker } from "@/components/dashboard/Pickers";
import { TrendChart } from "@/components/dashboard/charts";
import { Card, Empty, ErrorBox, Kpi, PageHeader, Rating, SmallSample, TableWrap, Td, Th, fmt, ratingTone, RatingSeverity } from "@/components/dashboard/ui";

export const metadata: Metadata = { title: "Trainer profile · Echo" };

type Agg = { responses: number; teaching: number | null; content: number | null; pace: number | null; overall: number | null };
type Profile = Agg & {
  trainer: string;
  weekly: (Agg & { week_start: string })[];
  by_batch: (Agg & { batch_code: string; course: string })[];
  by_module: (Agg & { module_name: string })[];
  comments: { response_id: number; submitted_at: string; learner_name: string; batch_code: string; module_name: string; overall: number; liked: string | null; improve: string | null }[];
};

export default async function TrainersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const current = flatParams(sp);
  const sb = await supabaseSession();
  const options = await loadFilterOptions(sb);

  const trainers = options.trainers
    .filter((t) => (!filters.course || t.courses.includes(filters.course)) && (!filters.batch || t.batches.includes(filters.batch)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const trainerId = trainers.some((t) => t.id === filters.trainer) ? filters.trainer! : trainers[0]?.id;

  const res = trainerId
    ? await sb.rpc("dash_trainer", { p_trainer_id: trainerId, ...rpcArgs(filters, { trainer: false }) })
    : null;
  const p = (res?.data ?? null) as Profile | null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Trainer" accent="profile" description="How learners rate one trainer, across every batch and module they taught." />
      <FilterBar options={options} current={current} hideTrainer />
      <div>
        <ParamPicker
          current={current}
          param="trainer"
          label="Trainer"
          value={String(trainerId ?? "")}
          options={trainers.map((t) => ({ value: String(t.id), label: t.name }))}
        />
      </div>

      {res?.error && <ErrorBox message={res.error.message} />}
      {!trainerId && <Empty title="No trainers match these filters" />}

      {p && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Kpi label="Responses" value={String(p.responses)} />
            <Kpi label="Teaching" value={fmt(p.teaching)} tone={ratingTone(p.teaching)} />
            <Kpi label="Content" value={fmt(p.content)} tone={ratingTone(p.content)} />
            <Kpi label="Pace" value={fmt(p.pace)} tone={ratingTone(p.pace)} />
            <Kpi label="Overall" value={fmt(p.overall)} tone={ratingTone(p.overall)} />
          </div>

          <Card title="Performance over time (weekly)">
            {p.weekly.length ? <TrendChart data={p.weekly.map((w) => ({ ...w, label: w.week_start }))} /> : <Empty title="No responses for these filters" />}
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Breakdown title="By batch" rows={p.by_batch.map((r) => ({ key: r.batch_code, name: r.batch_code, sub: r.course, ...r }))} />
            <Breakdown title="By module" rows={p.by_module.map((r) => ({ key: r.module_name, name: r.module_name, sub: "", ...r }))} />
          </div>

          <Card title={`Learner comments (${p.comments.length})`}>
            {p.comments.length === 0 ? (
              <Empty title="No written comments for these filters" />
            ) : (
              <ul className="divide-y divide-line">
                {p.comments.map((c) => (
                  <li key={c.response_id} className="py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
                      <span className="font-medium text-ink">{c.learner_name}</span>
                      <span className="font-mono">{c.batch_code}</span>
                      <span>{c.module_name}</span>
                      <span>{new Date(c.submitted_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}</span>
                      <span>Overall <Rating value={c.overall} /></span>
                    </div>
                    {c.liked && <p className="mt-1.5 text-sm"><span className="mr-2 text-ok">Liked</span>{c.liked}</p>}
                    {c.improve && <p className="mt-1 text-sm"><span className="mr-2 text-warn">Improve</span>{c.improve}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: (Agg & { key: string; name: string; sub: string })[] }) {
  return (
    <div>
      <h2 className="micro mb-2">{title}</h2>
      <TableWrap>
        <thead>
          <tr><Th>{title.replace("By ", "")}</Th><Th right>Teaching</Th><Th right>Content</Th><Th right>Pace</Th><Th right>Overall</Th><Th right>Resp.</Th></tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <Td>
                <span className="font-medium">{r.name}</span>
                {r.sub && <span className="block text-xs text-subtle">{r.sub}</span>}
              </Td>
              <Td right><Rating value={r.teaching} /></Td>
              <Td right><Rating value={r.content} /></Td>
              <Td right><Rating value={r.pace} /></Td>
              <Td right>
                <Rating value={r.overall} />
                <span className="mt-1 block"><RatingSeverity overall={r.overall} responses={r.responses} /></span>
              </Td>
              <Td right mono>{r.responses}<SmallSample n={r.responses} /></Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
    </div>
  );
}
