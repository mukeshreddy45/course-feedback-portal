// Dashboard 4: One module across every batch that studied it, side by side,
// so differences in delivery (e.g. different trainers) stand out.
import type { Metadata } from "next";
import { supabaseSession } from "@/lib/supabase/session";
import { flatParams, loadFilterOptions, parseFilters, rpcArgs, type SearchParams } from "@/lib/dashboard/filters";
import FilterBar from "@/components/dashboard/FilterBar";
import { ParamPicker } from "@/components/dashboard/Pickers";
import { MetricBars } from "@/components/dashboard/charts";
import { Badge, Card, Empty, ErrorBox, PageHeader, Rating, SmallSample, TableWrap, Td, Th, TextLink, withParams, RatingSeverity } from "@/components/dashboard/ui";

export const metadata: Metadata = { title: "Module across batches · Echo" };

type Row = {
  batch_code: string; course: string; start_date: string; trainer_id: number; trainer_name: string; responses: number;
  teaching: number | null; content: number | null; pace: number | null; overall: number | null;
};

export default async function ModulesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const current = flatParams(sp);
  const sb = await supabaseSession();
  const options = await loadFilterOptions(sb);

  // Modules studied by more than one batch come first: they are the interesting comparisons.
  const batchCount = new Map<number, number>();
  for (const bm of options.batchModules) batchCount.set(bm.moduleId, (batchCount.get(bm.moduleId) ?? 0) + 1);
  const modules = [...options.modules].sort(
    (a, b) => (batchCount.get(b.id) ?? 0) - (batchCount.get(a.id) ?? 0) || a.name.localeCompare(b.name),
  );
  const requested = Number(current.module);
  const moduleId = modules.some((m) => m.id === requested) ? requested : modules.find((m) => m.name === "React")?.id ?? modules[0]?.id;
  const moduleName = modules.find((m) => m.id === moduleId)?.name ?? "";

  const res = moduleId ? await sb.rpc("dash_module_compare", { p_module_id: moduleId, ...rpcArgs(filters) }) : null;
  const rows = (res?.data ?? []) as Row[];
  const withData = rows.filter((r) => r.overall !== null);
  const gap =
    withData.length >= 2
      ? Math.max(...withData.map((r) => Number(r.overall))) - Math.min(...withData.map((r) => Number(r.overall)))
      : null;
  const best = withData.length ? withData.reduce((a, b) => (Number(b.overall) > Number(a.overall) ? b : a)) : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Module" accent="across batches" description="Compare how one module was delivered in every batch that studied it." />
      <FilterBar options={options} current={current} />

      <div className="flex flex-wrap items-center gap-3">
        <ParamPicker
          current={current}
          param="module"
          label="Module"
          value={String(moduleId ?? "")}
          options={modules.map((m) => ({ value: String(m.id), label: `${m.name} · ${batchCount.get(m.id) ?? 0} batch${(batchCount.get(m.id) ?? 0) === 1 ? "" : "es"}` }))}
        />
        {gap !== null && gap >= 0.5 && (
          <Badge tone="danger">
            {gap.toFixed(2)}-point gap in overall rating between batches
          </Badge>
        )}
        {gap !== null && gap < 0.5 && <Badge tone="ok">Consistent across batches ({gap.toFixed(2)} gap)</Badge>}
      </div>

      {res?.error && <ErrorBox message={res.error.message} />}
      {rows.length === 0 && !res?.error && <Empty title={`No batches studied ${moduleName} with these filters`} />}

      {rows.length > 0 && (
        <>
          <Card title={`${moduleName}: average ratings by batch`}>
            <MetricBars data={rows.map((r) => ({ label: `${r.batch_code} · ${r.trainer_name}`, teaching: r.teaching, content: r.content, pace: r.pace, overall: r.overall }))} />
          </Card>
          <TableWrap>
            <thead>
              <tr><Th>Batch</Th><Th>Trainer</Th><Th right>Teaching</Th><Th right>Content</Th><Th right>Pace</Th><Th right>Overall</Th><Th right>Responses</Th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.batch_code}>
                  <Td>
                    <span className="font-mono font-semibold">{r.batch_code}</span>
                    {best && best.batch_code === r.batch_code && withData.length > 1 && <span className="ml-2"><Badge tone="ok">Best</Badge></span>}
                    <span className="block text-xs text-subtle">{r.course}</span>
                  </Td>
                  <Td><TextLink href={withParams("/dashboard/trainers", current, { trainer: String(r.trainer_id), module: null })}>{r.trainer_name}</TextLink></Td>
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
        </>
      )}
    </div>
  );
}
