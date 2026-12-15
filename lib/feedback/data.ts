// Server-only database work for the feedback form.
// Never import this file into a "use client" component: it uses the secret key.
import { supabaseAdmin } from "@/lib/supabase/server";
import type { LearnerView } from "@/lib/feedback/schema";

type LearnerRow = { learner_id: string; name: string; batch_code: string };

/** Today's date in India, as YYYY-MM-DD. */
function todayIST(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

async function findLearner(email: string): Promise<LearnerRow | null> {
  const { data, error } = await supabaseAdmin()
    .from("learners")
    .select("learner_id,name,batch_code")
    .eq("email", email)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as LearnerRow | null) ?? null;
}

/** Everything the form needs for one learner, or null when the email is not registered. */
export async function getLearnerView(email: string): Promise<LearnerView | null> {
  const learner = await findLearner(email);
  if (!learner) return null;
  const db = supabaseAdmin();

  const [batchRes, modulesRes, doneRes] = await Promise.all([
    db.from("batches").select("course").eq("batch_code", learner.batch_code).single(),
    db
      .from("batch_modules")
      .select("batch_module_id, modules(name), trainers(name)")
      .eq("batch_code", learner.batch_code)
      // Only modules still in the programme that have started (or have no start date),
      // in programme order. The thank-you page suggests the next one in this order.
      .eq("active", true)
      .or(`starts_on.is.null,starts_on.lte.${todayIST()}`)
      .order("position", { ascending: true, nullsFirst: false })
      .order("batch_module_id"),
    db.from("feedback_responses").select("batch_module_id").eq("learner_id", learner.learner_id),
  ]);
  for (const r of [batchRes, modulesRes, doneRes]) if (r.error) throw new Error(r.error.message);

  const done = new Set((doneRes.data ?? []).map((r: { batch_module_id: number }) => r.batch_module_id));
  const modules = (modulesRes.data ?? []).map((r: Record<string, unknown>) => ({
    id: r.batch_module_id as number,
    name: one(r.modules as { name: string } | { name: string }[])?.name ?? "Module",
    trainer: one(r.trainers as { name: string } | { name: string }[])?.name ?? "Trainer",
    submitted: done.has(r.batch_module_id as number),
  }));

  return {
    firstName: learner.name.split(" ")[0],
    name: learner.name,
    batch: learner.batch_code,
    course: (batchRes.data as { course: string }).course,
    modules,
  };
}

export type SubmitResult =
  | { ok: true; responseId: number; view: LearnerView }
  | { ok: false; status: number; message: string; view?: LearnerView };

/** Saves one response after re-checking everything on the server. */
export async function saveFeedback(input: {
  email: string;
  batchModuleId: number;
  teaching: number;
  content: number;
  pace: number;
  overall: number;
  liked?: string | null;
  improve?: string | null;
}): Promise<SubmitResult> {
  const learner = await findLearner(input.email);
  if (!learner) return { ok: false, status: 404, message: "This email is not registered." };

  const db = supabaseAdmin();
  const { data: bm, error: bmError } = await db
    .from("batch_modules")
    .select("batch_module_id,batch_code,active,starts_on")
    .eq("batch_module_id", input.batchModuleId)
    .maybeSingle();
  if (bmError) throw new Error(bmError.message);
  const found = bm as { batch_code: string; active: boolean; starts_on: string | null } | null;
  if (!found || found.batch_code !== learner.batch_code) {
    return { ok: false, status: 400, message: "This module is not part of your batch." };
  }
  if (!found.active || (found.starts_on && found.starts_on > todayIST())) {
    return { ok: false, status: 400, message: "This module is not open for feedback." };
  }

  const { data, error } = await db
    .from("feedback_responses")
    .insert({
      learner_id: learner.learner_id,
      batch_code: learner.batch_code,
      batch_module_id: input.batchModuleId,
      teaching: input.teaching,
      content: input.content,
      pace: input.pace,
      overall: input.overall,
      liked: input.liked ?? null,
      improve: input.improve ?? null,
      submitted_at: new Date().toISOString(),
      source: "portal",
    })
    .select("response_id")
    .single();

  if (error) {
    // 23505 = unique violation: this learner already rated this module
    if (error.code === "23505") {
      const view = (await getLearnerView(input.email)) ?? undefined;
      return { ok: false, status: 409, message: "You have already submitted feedback for this module.", view };
    }
    throw new Error(error.message);
  }

  const view = (await getLearnerView(input.email))!;
  return { ok: true, responseId: (data as { response_id: number }).response_id, view };
}

/** Ask the tag-comments Edge Function to tag this response's comments (best effort). */
export async function tagComments(responseId: number): Promise<void> {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
  const token = process.env.TAG_COMMENTS_TOKEN;
  if (!base || !token) return; // not configured: the backfill script can tag it later
  try {
    await fetch(`${base}/functions/v1/tag-comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-echo-token": token },
      body: JSON.stringify({ response_ids: [responseId], budget: 4 }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    // Tagging is optional: the response is already saved, and the backfill will catch up.
  }
}
