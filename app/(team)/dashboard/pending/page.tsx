// Dashboard 3: Pending feedback. Pick a batch and module to list the learners who
// have not submitted feedback for it, with contact details for follow-up.
import type { Metadata } from "next";
import { supabaseSession } from "@/lib/supabase/session";
import { flatParams, loadFilterOptions, parseFilters, type SearchParams } from "@/lib/dashboard/filters";
import FilterBar from "@/components/dashboard/FilterBar";
import { BatchModulePicker, CopyButton, ReminderLinkButton } from "@/components/dashboard/Pickers";
import { Badge, Card, Empty, ErrorBox, PageHeader, TableWrap, Td, Th } from "@/components/dashboard/ui";

export const metadata: Metadata = { title: "Pending feedback · Echo" };

type PendingRow = {
  learner_id: string; learner_name: string; email: string; phone: string;
  batch_code: string; module_name: string; trainer_name: string; status: string;
};

export default async function PendingPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const filters = parseFilters(sp);
  const current = flatParams(sp);
  const sb = await supabaseSession();
  const options = await loadFilterOptions(sb);

  // The course / batch / trainer filters narrow the choices in the picker.
  const choices = options.batchModules.filter(
    (bm) =>
      (!filters.course || bm.course === filters.course) &&
      (!filters.batch || bm.batch === filters.batch) &&
      (!filters.trainer || bm.trainerId === filters.trainer),
  );
  const bmId = Number(current.bm);
  const selected = choices.find((c) => c.id === bmId) ?? null;

  let rows: PendingRow[] = [];
  let total = 0;
  let error: string | null = null;
  if (selected) {
    const [pendingRes, countRes] = await Promise.all([
      sb.rpc("dash_pending", { p_batch_module_id: selected.id }),
      sb.from("learners").select("learner_id", { count: "exact", head: true }).eq("batch_code", selected.batch),
    ]);
    rows = (pendingRes.data ?? []) as PendingRow[];
    total = countRes.count ?? 0;
    error = pendingRes.error?.message ?? null;
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Pending" accent="feedback" description="Learners who have not yet submitted feedback for a module." />
      <FilterBar options={options} current={current} hideDates />

      <Card title="Choose batch and module">
        <BatchModulePicker key={selected?.id ?? "none"} current={current} options={choices} selected={selected?.id ?? null} />
        <p className="mt-2 text-xs text-subtle">The date filter does not apply here: pending means never submitted.</p>
      </Card>

      {error && <ErrorBox message={error} />}
      {!selected && <Empty title="Pick a batch and a module">The list of learners who still owe feedback appears here.</Empty>}

      {selected && !error && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <span className="font-mono text-2xl font-semibold tabular-nums">{rows.length}</span>
              <span className="text-muted"> of {total} learners in </span>
              <span className="font-mono">{selected.batch}</span>
              <span className="text-muted"> have not rated </span>
              <span className="font-medium">{selected.module}</span>
              <span className="text-muted"> ({selected.trainer})</span>
            </p>
            {rows.length > 0 && <ReminderLinkButton module={selected.module} />}
          </div>

          {rows.length === 0 ? (
            <Empty title="Everyone has submitted 🎉">No pending learners for this module.</Empty>
          ) : (
            <TableWrap>
              <thead>
                <tr><Th>Learner</Th><Th>Email</Th><Th>Phone</Th><Th>Batch</Th><Th>Module</Th><Th>Status</Th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.learner_id}>
                    <Td>
                      <span className="font-medium">{r.learner_name}</span>
                      <span className="block font-mono text-[11px] text-subtle">{r.learner_id}</span>
                    </Td>
                    <Td><span className="break-all">{r.email}</span></Td>
                    <Td>
                      <span className="inline-flex items-center gap-2">
                        <span className="font-mono tabular-nums">{r.phone}</span>
                        <CopyButton text={r.phone} />
                      </span>
                    </Td>
                    <Td mono>{r.batch_code}</Td>
                    <Td>{r.module_name}</Td>
                    <Td><Badge tone="warn">{r.status}</Badge></Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </>
      )}
    </div>
  );
}
