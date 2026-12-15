// =====================================================================
// tag-comments  ·  Supabase Edge Function (Stage 4)
//
// Tags learner comments with up to 2 themes using Supabase's built-in
// gte-small embedding model. Nothing leaves Supabase: no external AI API.
//
// Request body (JSON):
//   { "mode": "backfill" }              tag every comment that has no theme yet
//   { "response_ids": [123, 124] }      tag specific responses (used after a portal submission)
//   optional "budget": 1-15              sentences to embed in this call (default 6)
//
// Access: every call must send the header  x-echo-token: <TAG_COMMENTS_TOKEN>
// The token is a long random value stored in Edge Functions -> Secrets and in
// Vercel (server only). Calls without it are refused with 401.
// Keep "Verify JWT with legacy secret" OFF: this token check replaces it.
//
// The function only ADDS missing tags and returns counts. It never returns
// comment text or personal data, and never deletes anything.
// To re-tag everything: run `delete from comment_themes;` in SQL, then backfill.
// =====================================================================
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import postgres from "npm:postgres@3.4.5";

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 1 });
const model = new Supabase.ai.Session("gte-small");

// The free plan allows only a little compute per call, so each call embeds a
// small batch (default 6, max 15). Work is saved after every sentence; when more
// remains the reply says so and you simply call again (scripts/run_backfill.py does this).
const DEFAULT_BUDGET = 6;
const MAX_BUDGET = 15;

type Vec = number[];
type Field = "liked" | "improve";

async function embed(text: string): Promise<Vec> {
  const out = await model.run(text, { mean_pool: true, normalize: true });
  return Array.from(out as ArrayLike<number>);
}

// Vectors are normalised, so the dot product is the cosine similarity.
// Rounded to 4 decimals and kept within [-1, 1]: identical sentences can
// otherwise come out as 1.0000001 because of floating-point rounding.
function similarity(a: Vec, b: Vec): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return Math.round(Math.min(1, Math.max(-1, s)) * 10000) / 10000;
}

const keyOf = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function handle(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ error: "Use POST with a JSON body." }, 405);
    const body = await req.json().catch(() => ({}));
    const ids: number[] | null = Array.isArray(body.response_ids)
      ? body.response_ids.map(Number).filter(Number.isFinite).slice(0, 200)
      : null;
    if (!ids && body.mode !== "backfill") {
      return json({ error: 'Send {"mode":"backfill"} or {"response_ids":[...]}' }, 400);
    }

    let budget = Math.min(Math.max(Number(body.budget) || DEFAULT_BUDGET, 1), MAX_BUDGET);

    // 1. Make sure every theme example has its vector (done once, then reused).
    const missing = await sql<{ theme_code: string; example: string }[]>`
      select theme_code, example from theme_examples where embedding is null limit ${budget}`;
    for (const m of missing) {
      const v = await embed(m.example);
      await sql`update theme_examples set embedding = ${sql.json(v)}
                where theme_code = ${m.theme_code} and example = ${m.example}`;
      budget--;
    }
    const [{ n: examplesLeft }] = await sql<{ n: number }[]>`
      select count(*)::int as n from theme_examples where embedding is null`;
    if (examplesLeft > 0) {
      return json({ status: "preparing themes", theme_examples_remaining: examplesLeft,
                    next: "Call again to continue." });
    }

    // 2. Load settings and theme vectors.
    const [settings] = await sql<{ min_score: number; second_margin: number }[]>`
      select min_score, second_margin from theme_settings limit 1`;
    const themeRows = await sql<{ theme_code: string; field: Field; is_other: boolean; embedding: Vec }[]>`
      select t.theme_code, t.field, t.is_other, e.embedding
      from themes t left join theme_examples e using (theme_code)`;
    const themes: Record<Field, Map<string, Vec[]>> = { liked: new Map(), improve: new Map() };
    const otherCode: Record<Field, string> = { liked: "liked_other", improve: "improve_other" };
    for (const r of themeRows) {
      if (r.is_other) { otherCode[r.field] = r.theme_code; continue; }
      if (!r.embedding) continue;
      if (!themes[r.field].has(r.theme_code)) themes[r.field].set(r.theme_code, []);
      themes[r.field].get(r.theme_code)!.push(r.embedding);
    }

    // 3. Comments that still need themes.
    const pending = await sql<{ response_id: number; field: Field; text: string }[]>`
      select fr.response_id, c.field, c.text
      from feedback_responses fr
      cross join lateral (values ('liked', fr.liked), ('improve', fr.improve)) as c(field, text)
      where c.text is not null and btrim(c.text) <> ''
        and not exists (select 1 from comment_themes ct
                        where ct.response_id = fr.response_id and ct.field = c.field)
        and (${ids === null} or fr.response_id = any(${ids ?? [0]}))
      order by fr.response_id`;

    // 4. Embed each DISTINCT comment text once (many learners write the same words).
    const vectors = new Map<string, Vec>();
    for (const p of pending) {
      const k = keyOf(p.text);
      if (vectors.has(k)) continue;
      if (budget <= 0) break;
      vectors.set(k, await embed(p.text));
      budget--;
    }

    // 5. Score against each theme of that box; keep up to 2; "Other" when unsure.
    const rows: { response_id: number; field: Field; rank: number; theme_code: string; score: number }[] = [];
    const counts: Record<string, number> = {};
    let done = 0, bestSum = 0;
    for (const p of pending) {
      const v = vectors.get(keyOf(p.text));
      if (!v) continue;
      const scored = [...themes[p.field].entries()]
        .map(([code, exs]) => ({ code, score: Math.max(...exs.map((e) => similarity(v, e))) }))
        .sort((a, b) => b.score - a.score);
      const [first, second] = scored;
      done++; bestSum += first.score;
      if (first.score < settings.min_score) {
        rows.push({ response_id: p.response_id, field: p.field, rank: 1, theme_code: otherCode[p.field], score: first.score });
        counts[otherCode[p.field]] = (counts[otherCode[p.field]] ?? 0) + 1;
        continue;
      }
      rows.push({ response_id: p.response_id, field: p.field, rank: 1, theme_code: first.code, score: first.score });
      counts[first.code] = (counts[first.code] ?? 0) + 1;
      if (second && second.score >= settings.min_score && first.score - second.score <= settings.second_margin) {
        rows.push({ response_id: p.response_id, field: p.field, rank: 2, theme_code: second.code, score: second.score });
        counts[second.code] = (counts[second.code] ?? 0) + 1;
      }
    }

    if (rows.length) {
      await sql`insert into comment_themes ${sql(rows, "response_id", "field", "rank", "theme_code", "score")}
                on conflict do nothing`;
    }

    return json({
      status: done === pending.length ? "done" : "partly done",
      comments_tagged: done,
      comments_remaining: pending.length - done,
      next: done === pending.length ? null : "Call again to continue.",
      average_best_score: done ? Number((bestSum / done).toFixed(3)) : null,
      settings,
      tags_by_theme: counts,
    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
}

// Compare without leaking timing information.
function sameToken(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

Deno.serve((req: Request) => {
  const expected = Deno.env.get("TAG_COMMENTS_TOKEN") ?? "";
  if (expected.length < 20) {
    return json({ error: "TAG_COMMENTS_TOKEN is not set in Edge Functions -> Secrets." }, 500);
  }
  const given = req.headers.get("x-echo-token") ?? "";
  if (!sameToken(given, expected)) {
    return json({ error: "Not allowed. Send the x-echo-token header." }, 401);
  }
  return handle(req);
});
