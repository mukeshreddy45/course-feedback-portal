// Rules for programme plans sent by the LMS. Pure functions (no database), so they
// can be tested on their own. The database function apply_programme_batch() then
// applies each clean batch in one transaction.
//
// A plan is the batch's COMPLETE module list. That is why one bad module row
// rejects the whole batch: applying half a plan would hide or remove modules
// that the LMS still has.

export const MAX_BATCHES_PER_CALL = 50;
export const MAX_MODULES_PER_BATCH = 40;

export type PlanModule = {
  module: string;
  trainer: string;
  position: number | null;
  starts_on: string | null; // YYYY-MM-DD
  ends_on: string | null;
};

export type BatchPlan = {
  batch_code: string;
  course: string;
  start_date: string;
  modules: PlanModule[];
};

export type BatchResult = {
  row: number; // 1-based position in the request
  batch_code: string | null;
  status: "created" | "updated" | "unchanged" | "rejected";
  reason?: string;
  changes?: string[];
};

const BATCH = /^[A-Z0-9][A-Z0-9_-]{1,29}$/;

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim().replace(/\s+/g, " ") : "");

/** Same key as the Excel cleaning: lowercase letters and digits only. */
export const moduleKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

function isDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

function optionalDate(v: unknown, label: string): { ok: true; value: string | null } | { ok: false; reason: string } {
  const s = text(v);
  if (!s) return { ok: true, value: null };
  return isDate(s) ? { ok: true, value: s } : { ok: false, reason: `${label} must be a date like 2027-01-11` };
}

/** Cleans one batch plan. Returns the clean plan, or the reason it can't be used. */
export function cleanBatch(raw: unknown): { ok: true; plan: BatchPlan } | { ok: false; reason: string; batchCode: string | null } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, reason: "Not an object", batchCode: null };
  const r = raw as Record<string, unknown>;
  const batch_code = text(r.batch_code).toUpperCase();
  const course = text(r.course);
  const start_date = text(r.start_date);
  const code = batch_code || null;
  const fail = (reason: string) => ({ ok: false as const, reason, batchCode: code });

  const missing = (["batch_code", "course", "start_date"] as const).filter((k) => !{ batch_code, course, start_date }[k]);
  if (missing.length) return fail(`Missing ${missing.join(", ")}`);
  if (!BATCH.test(batch_code)) return fail("batch_code may only contain letters, digits, - and _ (2 to 30)");
  if (course.length > 80) return fail("course is longer than 80 characters");
  if (!isDate(start_date)) return fail("start_date must be a date like 2027-01-11");
  if (!Array.isArray(r.modules) || r.modules.length === 0) {
    return fail("modules must list the batch's complete plan (at least one module)");
  }
  if (r.modules.length > MAX_MODULES_PER_BATCH) return fail(`At most ${MAX_MODULES_PER_BATCH} modules per batch`);

  const modules: PlanModule[] = [];
  const seen = new Set<string>();
  for (const [i, m] of r.modules.entries()) {
    const at = `Module ${i + 1}`;
    if (!m || typeof m !== "object" || Array.isArray(m)) return fail(`${at}: not an object`);
    const mm = m as Record<string, unknown>;
    const module = text(mm.module);
    const trainer = text(mm.trainer);
    if (!module || !trainer) return fail(`${at}: module and trainer are required`);
    if (module.length > 80 || trainer.length > 80) return fail(`${at}: names must be 80 characters or less`);
    const key = moduleKey(module);
    if (!key) return fail(`${at}: module name needs letters or digits`);
    if (seen.has(key)) return fail(`${at}: ${module} is listed twice`);
    seen.add(key);

    let position: number | null = null;
    if (mm.position !== undefined && mm.position !== null && mm.position !== "") {
      const p = Number(mm.position);
      if (!Number.isInteger(p) || p < 1 || p > 999) return fail(`${at}: position must be a whole number from 1 to 999`);
      position = p;
    }
    const from = optionalDate(mm.starts_on, `${at}: starts_on`);
    if (!from.ok) return fail(from.reason);
    const to = optionalDate(mm.ends_on, `${at}: ends_on`);
    if (!to.ok) return fail(to.reason);
    if (from.value && to.value && to.value < from.value) return fail(`${at}: ends_on is before starts_on`);

    modules.push({ module, trainer, position, starts_on: from.value, ends_on: to.value });
  }
  return { ok: true, plan: { batch_code, course, start_date, modules } };
}

/** Cleans every batch; the same batch twice in one call rejects the earlier copy. */
export function planProgramme(rows: unknown[]): { results: BatchResult[]; toApply: { row: number; plan: BatchPlan }[] } {
  const results: BatchResult[] = new Array(rows.length);
  const cleaned = rows.map(cleanBatch);
  const lastRow = new Map<string, number>();
  cleaned.forEach((c, i) => {
    if (c.ok) lastRow.set(c.plan.batch_code, i);
  });

  const toApply: { row: number; plan: BatchPlan }[] = [];
  cleaned.forEach((c, i) => {
    if (!c.ok) {
      results[i] = { row: i + 1, batch_code: c.batchCode, status: "rejected", reason: c.reason };
    } else if (lastRow.get(c.plan.batch_code) !== i) {
      results[i] = { row: i + 1, batch_code: c.plan.batch_code, status: "rejected", reason: "Batch listed twice in this request (a later copy is used)" };
    } else {
      toApply.push({ row: i + 1, plan: c.plan });
    }
  });
  return { results, toApply };
}

export function summariseBatches(results: BatchResult[]) {
  const count = (s: BatchResult["status"]) => results.filter((r) => r.status === s).length;
  return {
    received: results.length,
    created: count("created"),
    updated: count("updated"),
    unchanged: count("unchanged"),
    rejected: count("rejected"),
  };
}
