// Small rate limit for the public endpoints (email lookup, feedback submit), so the
// learner list cannot be guessed by scripting thousands of emails.
// Kept in memory per server instance: simple and free. It slows abuse down rather
// than being a perfect global counter, which is enough for this portal.
const hits = new Map<string, { count: number; resetAt: number }>();

export function clientKey(req: Request, scope: string): string {
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  const ip = fwd.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  return `${scope}:${ip}`;
}

/** Returns true when this caller is over the limit. */
export function tooManyRequests(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    }
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}
