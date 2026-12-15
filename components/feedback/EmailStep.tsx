"use client";

import { useState } from "react";
import { PrimaryButton, Notice } from "@/components/feedback/ui";

// Step 1: the learner types their registered email.
export default function EmailStep({
  busy,
  error,
  onSubmit,
}: {
  busy: boolean;
  error: string | null;
  onSubmit: (email: string) => void;
}) {
  const [email, setEmail] = useState("");

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) onSubmit(email);
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <p className="micro">Step 1 of 2</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">Rate your modules</h2>
        <p className="mt-1.5 text-sm text-muted">Enter the email you registered with. It takes under a minute.</p>
      </div>

      <label className="block rounded-2xl border border-line bg-surface-2 px-4 pb-2.5 pt-2 focus-within:border-brand">
        <span className="micro block">Registered email</span>
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="mt-1 w-full bg-transparent text-base text-ink outline-none placeholder:text-subtle"
        />
      </label>

      {error && <Notice tone="error">{error}</Notice>}

      <PrimaryButton busy={busy} disabled={email.trim() === ""}>
        {busy ? "Checking…" : "Continue"}
      </PrimaryButton>

      <p className="text-xs text-subtle">
        Your email is only used to find your batch. Nothing is stored on this device.
      </p>
    </form>
  );
}
