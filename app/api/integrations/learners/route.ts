// POST /api/integrations/learners  ·  Learner sync for the enrolment system (add-on)
//
// Header:  Authorization: Bearer <ENROLMENT_SYNC_TOKEN>
// Body:    { "learners": [ { learner_id, name, email, phone, batch_code }, ... ] }   (max 500)
// Reply:   { summary: { received, created, updated, rejected }, results: [ { row, learner_id, status, reason? } ] }
//
// It only adds or updates learners. It cannot read feedback, delete anything, or
// return personal data. Sending the same learner again just updates them.
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { clientKey, tooManyRequests } from "@/lib/rateLimit";
import { MAX_LEARNERS_PER_CALL, planSync, summarise } from "@/lib/integrations/learnerSyncRules";

export const dynamic = "force-dynamic";

function authorised(req: Request): boolean | "not-configured" {
  const expected = process.env.ENROLMENT_SYNC_TOKEN ?? "";
  if (expected.length < 20) return "not-configured";
  const header = req.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function deny(req: Request) {
  const auth = authorised(req);
  if (auth === "not-configured") {
    return NextResponse.json({ error: "Learner sync is not configured (ENROLMENT_SYNC_TOKEN is missing)." }, { status: 503 });
  }
  if (!auth) return NextResponse.json({ error: "Not allowed. Send Authorization: Bearer <token>." }, { status: 401 });
  return null;
}

/** GET with the token: a simple connection test for the enrolment system. */
export async function GET(req: Request) {
  const denied = deny(req);
  if (denied) return denied;
  return NextResponse.json({ ok: true, accepts: "POST { learners: [...] }", max_per_call: MAX_LEARNERS_PER_CALL });
}

export async function POST(req: Request) {
  if (tooManyRequests(clientKey(req, "sync"), 30, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
  }
  const denied = deny(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as { learners?: unknown } | null;
  const rows = body && Array.isArray(body.learners) ? body.learners : null;
  if (!rows) return NextResponse.json({ error: 'Send JSON like { "learners": [ ... ] }.' }, { status: 400 });
  if (rows.length === 0) return NextResponse.json({ error: "The learners list is empty." }, { status: 400 });
  if (rows.length > MAX_LEARNERS_PER_CALL) {
    return NextResponse.json({ error: `Send at most ${MAX_LEARNERS_PER_CALL} learners per call.` }, { status: 413 });
  }

  try {
    const db = supabaseAdmin();
    const emails = rows
      .map((r) => (r && typeof r === "object" ? String((r as Record<string, unknown>).email ?? "") : ""))
      .map((e) => e.replace(/\s+/g, "").toLowerCase())
      .filter(Boolean);
    const ids = rows
      .map((r) => (r && typeof r === "object" ? String((r as Record<string, unknown>).learner_id ?? "").trim() : ""))
      .filter(Boolean);

    const [batchesRes, byEmailRes, byIdRes] = await Promise.all([
      db.from("batches").select("batch_code"),
      emails.length ? db.from("learners").select("learner_id,email").in("email", emails) : Promise.resolve({ data: [], error: null }),
      ids.length ? db.from("learners").select("learner_id").in("learner_id", ids) : Promise.resolve({ data: [], error: null }),
    ]);
    const err = batchesRes.error ?? byEmailRes.error ?? byIdRes.error;
    if (err) throw new Error(err.message);

    const { results, toSave } = planSync(rows, {
      batches: new Set(((batchesRes.data ?? []) as { batch_code: string }[]).map((b) => b.batch_code)),
      idByEmail: new Map(((byEmailRes.data ?? []) as { learner_id: string; email: string }[]).map((l) => [l.email, l.learner_id])),
      ids: new Set(((byIdRes.data ?? []) as { learner_id: string }[]).map((l) => l.learner_id)),
    });

    if (toSave.length) {
      const { error } = await db.from("learners").upsert(toSave, { onConflict: "learner_id" });
      if (error) throw new Error(error.message);
    }

    const summary = summarise(results);
    // Log counts and reasons only (no names, emails or phones).
    await db.from("sync_log").insert({
      ...summary,
      rejections: results.filter((r) => r.status === "rejected").map((r) => ({ row: r.row, learner_id: r.learner_id, reason: r.reason })),
    });

    return NextResponse.json({ summary, results }, { status: summary.rejected && !toSave.length ? 422 : 200 });
  } catch {
    return NextResponse.json({ error: "The sync failed on the server. Nothing was partially saved; please retry." }, { status: 500 });
  }
}
