"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { Notice, PrimaryButton } from "@/components/feedback/ui";

// Team sign-in with email + password (Supabase Auth). Accounts are created by the admin;
// there is no public sign-up.
export default function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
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
        <p className="micro">Team sign in</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Welcome <span className="font-serif font-normal italic text-brand-ink">back</span>
        </h1>
        <p className="mt-1.5 text-sm text-muted">Use the work email and password your admin set up.</p>
      </div>

      <label className="block rounded-2xl border border-line bg-surface-2 px-4 pb-2.5 pt-2 focus-within:border-brand">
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

      <label className="block rounded-2xl border border-line bg-surface-2 px-4 pb-2.5 pt-2 focus-within:border-brand">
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

      {error && <Notice tone="error">{error}</Notice>}

      <PrimaryButton busy={busy} disabled={!email || !password}>
        {busy ? "Signing in…" : "Sign in"}
      </PrimaryButton>

      <p className="rounded-2xl border border-line px-4 py-3 text-xs text-muted">
        No account, or forgot your password? Ask your admin. Accounts are created by the team, not by sign-up.
      </p>
    </form>
  );
}
