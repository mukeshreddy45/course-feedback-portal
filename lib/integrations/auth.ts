// Shared access check for the LMS / enrolment integration endpoints.
// Both endpoints use the same private token: ENROLMENT_SYNC_TOKEN (server only).
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

function authorised(req: Request): boolean | "not-configured" {
  const expected = process.env.ENROLMENT_SYNC_TOKEN ?? "";
  if (expected.length < 20) return "not-configured";
  const header = req.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b); // constant-time compare
}

/** Returns an error response when the caller is not allowed, otherwise null. */
export function denyIntegration(req: Request): NextResponse | null {
  const auth = authorised(req);
  if (auth === "not-configured") {
    return NextResponse.json({ error: "The integration is not configured (ENROLMENT_SYNC_TOKEN is missing)." }, { status: 503 });
  }
  if (!auth) return NextResponse.json({ error: "Not allowed. Send Authorization: Bearer <token>." }, { status: 401 });
  return null;
}
