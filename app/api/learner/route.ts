// POST /api/learner  { email }  ->  the learner's name, batch, course and modules.
// Runs on the server; the browser never talks to the database directly.
import { NextResponse } from "next/server";
import { lookupSchema } from "@/lib/feedback/schema";
import { getLearnerView } from "@/lib/feedback/data";
import { clientKey, tooManyRequests } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (tooManyRequests(clientKey(req, "lookup"), 20, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again in a few minutes." }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Enter a valid email address." }, { status: 400 });
  }
  try {
    const view = await getLearnerView(parsed.data.email);
    if (!view) return NextResponse.json({ error: "This email is not registered." }, { status: 404 });
    return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
