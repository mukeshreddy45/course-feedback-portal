// Supabase clients that run ONLY on our server (pages, API routes).
// Never import this file into a "use client" component.
import { createClient } from "@supabase/supabase-js";

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v : undefined;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    env("NEXT_PUBLIC_SUPABASE_URL") &&
      env("SUPABASE_SECRET_KEY") &&
      env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  );
}

/** Full-access client using the secret key. Server only. */
export function supabaseAdmin() {
  const url = env("NEXT_PUBLIC_SUPABASE_URL");
  const key = env("SUPABASE_SECRET_KEY");
  if (!url || !key) throw new Error("Supabase environment variables are missing.");
  return createClient(url, key, noSession);
}

/** Client with the public key: sees only what the public may see (nothing). */
export function supabasePublic() {
  const url = env("NEXT_PUBLIC_SUPABASE_URL");
  const key = env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) throw new Error("Supabase environment variables are missing.");
  return createClient(url, key, noSession);
}
