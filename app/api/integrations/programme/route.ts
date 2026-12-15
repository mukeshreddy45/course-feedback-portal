// POST /api/integrations/programme  ·  Programme sync for the LMS (add-on)
//
// Header:  Authorization: Bearer <ENROLMENT_SYNC_TOKEN>
// Body:    { "batches": [ { batch_code, course, start_date,
//                           modules: [ { module, trainer, position?, starts_on?, ends_on? } ] } ] }   (max 50 batches)
// Reply:   { summary, results: [ { row, batch_code, status, changes? | reason? } ] }
//
// Each batch's module list is its COMPLETE plan. Per batch, all or nothing:
//   new batch → created; new module → added; trainer/order/dates → updated;
//   module missing from the plan → removed, or hidden when it already has feedback.
// Old feedback always stays with the trainer who taught it.
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { clientKey, tooManyRequests } from "@/lib/rateLimit";
import { denyIntegration } from "@/lib/integrations/auth";
import { MAX_BATCHES_PER_CALL, planProgramme, summariseBatches, type BatchResult } from "@/lib/integrations/programmeSyncRules";

export const dynamic = "force-dynamic";

/** GET with the token: a simple connection test for the LMS. */
export async function GET(req: Request) {
  const denied = denyIntegration(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, accepts: "POST { batches: [...] }", max_per_call: MAX_BATCHES_PER_CALL });
}

export async function POST(req: Request) {
  if (tooManyRequests(clientKey(req, "programme"), 30, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
  }
  const denied = denyIntegration(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as { batches?: unknown } | null;
  const rows = body && Array.isArray(body.batches) ? body.batches : null;
  if (!rows) return NextResponse.json({ error: 'Send JSON like { "batches": [ ... ] }.' }, { status: 400 });
  if (rows.length === 0) return NextResponse.json({ error: "The batches list is empty." }, { status: 400 });
  if (rows.length > MAX_BATCHES_PER_CALL) {
    return NextResponse.json({ error: `Send at most ${MAX_BATCHES_PER_CALL} batches per call.` }, { status: 413 });
  }

  const { results, toApply } = planProgramme(rows);
  const db = supabaseAdmin();

  // One database transaction per batch: a failure never leaves a batch half-updated.
  for (const { row, plan } of toApply) {
    const { data, error } = await db.rpc("apply_programme_batch", { p: plan });
    if (error) {
      results[row - 1] = { row, batch_code: plan.batch_code, status: "rejected", reason: "Could not be saved; nothing changed for this batch. Please retry." };
      continue;
    }
    const r = data as { status: BatchResult["status"]; changes?: string[]; reason?: string };
    results[row - 1] = { row, batch_code: plan.batch_code, status: r.status, ...(r.reason ? { reason: r.reason } : {}), ...(r.changes ? { changes: r.changes } : {}) };
  }

  const summary = summariseBatches(results);
  // Log counts, changes and reasons (programme data only, no learner details).
  await db.from("sync_log").insert({
    source: "programme-api",
    received: summary.received,
    created: summary.created,
    updated: summary.updated + summary.unchanged,
    rejected: summary.rejected,
    rejections: results
      .filter((r) => r.status === "rejected" || (r.changes && r.changes.length))
      .map((r) => ({ row: r.row, batch_code: r.batch_code, status: r.status, ...(r.reason ? { reason: r.reason } : { changes: r.changes }) })),
  });

  const nothingSaved = summary.rejected === summary.received;
  return NextResponse.json({ summary, results }, { status: nothingSaved ? 422 : 200 });
}
