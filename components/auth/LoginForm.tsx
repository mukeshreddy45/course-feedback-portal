"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { Notice, PrimaryButton } from "@/components/feedback/ui";

// Team sign-in with email + password (Supabase Auth). Accounts are created by the admin;
// there is no public sign-up.
const FIELD =
  "block rounded-2xl border border-line bg-surface-solid/70 px-4 pb-2.5 pt-2 transition-colors focus-within:border-brand focus-within:ring-4 focus-within:ring-brand-dim";

export default function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0); // remounts the fields per attempt, so a wrong password shakes them once

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setTries((t) => t + 1);
    const { error: authError } = await supabaseBrowser().auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (authError) {
      setError("Wrong email or password.");
      setBusy(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div>
        <p className="micro">Staff sign in</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight">Welcome back</h2>
        <p className="mt-1.5 text-sm text-muted">Use the work email and password your admin set up.</p>
      </div>

      <div key={tries} className={error ? "shake flex flex-col gap-4" : "flex flex-col gap-4"}>
      <label className={FIELD}>
        <span className="micro block">Work email</span>
        <input
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@techademy.com"
          className="mt-1 w-full bg-transparent text-base outline-none placeholder:text-subtle"
        />
      </label>

      <label className={FIELD}>
        <span className="flex items-center justify-between">
          <span className="micro">Password</span>
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="rounded-full bg-surface px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-muted"
          >
            {show ? "Hide" : "Show"}
          </button>
        </span>
        <input
          type={show ? "text" : "password"}
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full bg-transparent text-base outline-none"
        />
      </label>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <PrimaryButton tone="ink" busy={busy} disabled={!email || !password}>
        {busy ? "Signing in…" : "Sign in"}
      </PrimaryButton>

      <p className="flex items-center justify-between gap-3 text-xs text-subtle">
        <span>Forgot it? Your admin can reset it.</span>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-ok">
          <span className="size-1.5 rounded-full bg-ok" aria-hidden="true" />
          Staff only
        </span>
      </p>
    </form>
  );
}
