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
  const [tries, setTries] = useState(0); // remounts the field per attempt, so an error shakes it once

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        setTries((t) => t + 1);
        onSubmit(email);
      }}
      className="flex flex-col gap-4"
    >
      {/* Phones: the headline lives here, above the field. */}
      <div className="lg:hidden">
        <p className="micro">Techademy · learner feedback</p>
        <h1 className="mt-2 text-4xl font-semibold leading-[1.04] tracking-[-0.04em]">
          Your voice.
          <br />
          <span className="font-normal text-subtle">Better classes.</span>
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Rate your modules in two minutes. Your trainers use it to shape what comes next.
        </p>
      </div>
      <div className="hidden lg:block">
        <p className="micro">Step 1 of 2</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">Find your batch</h2>
        <p className="mt-1.5 text-sm text-muted">Enter the email you registered with.</p>
      </div>

      <label
        key={tries}
        className={`block rounded-2xl border bg-surface-solid/70 px-4 pb-2.5 pt-2 transition-colors focus-within:border-brand focus-within:ring-4 focus-within:ring-brand-dim ${
          error ? "shake border-danger/60" : "border-line"
        }`}
      >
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

      <p className="text-xs text-subtle">Used only to find your batch and modules.</p>
    </form>
  );
}
