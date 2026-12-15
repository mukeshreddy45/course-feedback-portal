// POST /api/feedback  ->  validates and saves one response, then tags its comments.
import { after, NextResponse } from "next/server";
import { submitSchema } from "@/lib/feedback/schema";
import { saveFeedback, tagComments } from "@/lib/feedback/data";
import { clientKey, tooManyRequests } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (tooManyRequests(clientKey(req, "submit"), 30, 10 * 60 * 1000)) {
    return NextResponse.json({ error: "Too many attempts. Please try again in a few minutes." }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the form." }, { status: 400 });
  }
  try {
    const result = await saveFeedback(parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.message, view: result.view }, { status: result.status });
    }
    // Tag the comments after the reply is sent, so the learner never waits for it.
    after(() => tagComments(result.responseId));
    return NextResponse.json({ ok: true, view: result.view }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
