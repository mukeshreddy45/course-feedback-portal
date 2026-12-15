// Rules for learners sent by the enrolment system. Pure functions (no database),
// so they can be tested on their own. Same cleaning rules as the Excel import.

export const MAX_LEARNERS_PER_CALL = 500;

export type IncomingLearner = {
  learner_id: string;
  name: string;
  email: string;
  phone: string;
  batch_code: string;
};

export type RowResult = {
  row: number; // 1-based position in the request
  learner_id: string | null;
  status: "created" | "updated" | "rejected";
  reason?: string;
};

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/;
const PHONE = /^\+?[0-9][0-9 -]{5,18}[0-9]$/;

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

/** Cleans one row. Returns the clean learner, or the reason it can't be used. */
export function cleanRow(raw: unknown): { ok: true; learner: IncomingLearner } | { ok: false; reason: string; learnerId: string | null } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, reason: "Not an object", learnerId: null };
  const r = raw as Record<string, unknown>;
  const learner_id = text(r.learner_id);
  const name = text(r.name).replace(/\s+/g, " ");
  const email = text(r.email).replace(/\s+/g, "").toLowerCase();
  const phone = text(r.phone);
  const batch_code = text(r.batch_code).toUpperCase();
  const id = learner_id || null;

  const missing = (["learner_id", "name", "email", "phone", "batch_code"] as const).filter(
    (k) => !{ learner_id, name, email, phone, batch_code }[k],
  );
  if (missing.length) return { ok: false, reason: `Missing ${missing.join(", ")}`, learnerId: id };
  if (!ID.test(learner_id)) return { ok: false, reason: "learner_id may only contain letters, digits, - and _ (max 40)", learnerId: id };
  if (name.length > 120) return { ok: false, reason: "name is longer than 120 characters", learnerId: id };
  if (!EMAIL.test(email)) return { ok: false, reason: "Invalid email format", learnerId: id };
  if (!PHONE.test(phone)) return { ok: false, reason: "Invalid phone number", learnerId: id };
  return { ok: true, learner: { learner_id, name, email, phone, batch_code } };
}

/**
 * Decides what happens to every row, given what is already in the database.
 * - unknown batch            -> rejected ("add the batch first")
 * - same learner twice       -> rejected (the earlier copy) so the result is predictable
 * - email owned by another learner (in DB or in this request) -> rejected
 * - learner_id already in DB -> updated, otherwise created
 */
export function planSync(
  rows: unknown[],
  existing: { batches: Set<string>; idByEmail: Map<string, string>; ids: Set<string> },
): { results: RowResult[]; toSave: IncomingLearner[] } {
  const results: RowResult[] = new Array(rows.length);
  const cleaned: { row: number; learner: IncomingLearner }[] = [];

  rows.forEach((raw, i) => {
    const c = cleanRow(raw);
    if (!c.ok) results[i] = { row: i + 1, learner_id: c.learnerId, status: "rejected", reason: c.reason };
    else cleaned.push({ row: i + 1, learner: c.learner });
  });

  // The last copy of a learner_id in the request wins; earlier copies are rejected.
  const lastIndexOfId = new Map<string, number>();
  cleaned.forEach((c, i) => lastIndexOfId.set(c.learner.learner_id, i));
  // An email may appear only once in the request.
  const emailCount = new Map<string, number>();
  cleaned.forEach((c, i) => {
    if (lastIndexOfId.get(c.learner.learner_id) === i) emailCount.set(c.learner.email, (emailCount.get(c.learner.email) ?? 0) + 1);
  });

  const toSave: IncomingLearner[] = [];
  cleaned.forEach((c, i) => {
    const l = c.learner;
    const reject = (reason: string) => (results[c.row - 1] = { row: c.row, learner_id: l.learner_id, status: "rejected", reason });
    if (lastIndexOfId.get(l.learner_id) !== i) return reject("Duplicate learner_id in this request (a later row is used)");
    if (!existing.batches.has(l.batch_code)) return reject(`Unknown batch ${l.batch_code}: send its programme to /api/integrations/programme first`);
    const owner = existing.idByEmail.get(l.email);
    // The learner who already owns this email keeps it; anyone else asking for it is rejected.
    if (owner && owner !== l.learner_id) return reject("This email already belongs to another learner");
    // A brand-new email requested by two different learners in one call is ambiguous: reject both.
    if (!owner && (emailCount.get(l.email) ?? 0) > 1) return reject("The same email is used by more than one learner in this request");
    results[c.row - 1] = { row: c.row, learner_id: l.learner_id, status: existing.ids.has(l.learner_id) ? "updated" : "created" };
    toSave.push(l);
  });

  return { results, toSave };
}

export function summarise(results: RowResult[]) {
  return {
    received: results.length,
    created: results.filter((r) => r.status === "created").length,
    updated: results.filter((r) => r.status === "updated").length,
    rejected: results.filter((r) => r.status === "rejected").length,
  };
}
