// The four dashboard filters (course, batch, trainer, date range) live in the page
// address, e.g. /dashboard?course=Data+Science&from=2026-11-01. This file reads them
// safely and loads the choices for the filter bar.
import type { SupabaseClient } from "@supabase/supabase-js";

export type SearchParams = Record<string, string | string[] | undefined>;

export type Filters = {
  course: string | null;
  batch: string | null;
  trainer: number | null;
  from: string | null;
  to: string | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function first(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() !== "" ? s.trim().slice(0, 80) : null;
}

export function parseFilters(sp: SearchParams): Filters {
  const trainer = Number(first(sp.trainer));
  const from = first(sp.from);
  const to = first(sp.to);
  return {
    course: first(sp.course),
    batch: first(sp.batch),
    trainer: Number.isInteger(trainer) && trainer > 0 ? trainer : null,
    from: from && DATE.test(from) ? from : null,
    to: to && DATE.test(to) ? to : null,
  };
}

/** Arguments for the dashboard SQL functions. */
export function rpcArgs(f: Filters, opts: { trainer?: boolean } = {}) {
  const args: Record<string, string | number | null> = {
    p_course: f.course,
    p_batch: f.batch,
    p_from: f.from,
    p_to: f.to,
  };
  if (opts.trainer !== false) args.p_trainer = f.trainer;
  return args;
}

/** All current search params as plain strings (to keep them when one filter changes). */
export function flatParams(sp: SearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) {
    const s = first(v);
    if (s) out[k] = s;
  }
  return out;
}

export type FilterOptions = {
  courses: string[];
  batches: { code: string; course: string }[];
  trainers: { id: number; name: string; courses: string[]; batches: string[] }[];
  modules: { id: number; name: string }[];
  batchModules: { id: number; batch: string; course: string; moduleId: number; module: string; trainerId: number; trainer: string }[];
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function loadFilterOptions(sb: SupabaseClient<any, any, any>): Promise<FilterOptions> {
  const [b, t, m, bm] = await Promise.all([
    sb.from("batches").select("batch_code,course,start_date").order("start_date"),
    sb.from("trainers").select("trainer_id,name").order("name"),
    sb.from("modules").select("module_id,name").order("name"),
    sb.from("batch_modules").select("batch_module_id,batch_code,module_id,trainer_id"),
  ]);
  const batches = ((b.data ?? []) as { batch_code: string; course: string }[]).map((r) => ({
    code: r.batch_code,
    course: r.course,
  }));
  const courseOf = new Map(batches.map((x) => [x.code, x.course]));
  const moduleName = new Map(((m.data ?? []) as { module_id: number; name: string }[]).map((r) => [r.module_id, r.name]));
  const trainerName = new Map(((t.data ?? []) as { trainer_id: number; name: string }[]).map((r) => [r.trainer_id, r.name]));
  const bms = ((bm.data ?? []) as { batch_module_id: number; batch_code: string; module_id: number; trainer_id: number }[]).map((r) => ({
    id: r.batch_module_id,
    batch: r.batch_code,
    course: courseOf.get(r.batch_code) ?? "",
    moduleId: r.module_id,
    module: moduleName.get(r.module_id) ?? "",
    trainerId: r.trainer_id,
    trainer: trainerName.get(r.trainer_id) ?? "",
  }));
  const trainers = [...trainerName.entries()].map(([id, name]) => ({
    id,
    name,
    courses: [...new Set(bms.filter((x) => x.trainerId === id).map((x) => x.course))],
    batches: [...new Set(bms.filter((x) => x.trainerId === id).map((x) => x.batch))],
  }));
  return {
    courses: [...new Set(batches.map((x) => x.course))].sort(),
    batches,
    trainers,
    modules: [...moduleName.entries()].map(([id, name]) => ({ id, name })),
    batchModules: bms.sort((a, z) => a.batch.localeCompare(z.batch) || a.module.localeCompare(z.module)),
  };
}

export function describeFilters(f: Filters, o: FilterOptions): string {
  const parts: string[] = [];
  if (f.course) parts.push(f.course);
  if (f.batch) parts.push(f.batch);
  if (f.trainer) parts.push(o.trainers.find((t) => t.id === f.trainer)?.name ?? "Trainer");
  if (f.from || f.to) parts.push(`${f.from ?? "start"} → ${f.to ?? "today"}`);
  return parts.length ? parts.join(" · ") : "All courses, batches and trainers";
}
