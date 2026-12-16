"use client";

// Friendly message when a team page fails (e.g. the database is briefly unreachable).
// Nothing technical or personal is shown; "Try again" reloads just this page.
import { useEffect } from "react";
import Link from "next/link";

export default function TeamError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto mt-10 max-w-md rounded-[28px] border border-danger/30 bg-danger/5 glass p-8 text-center">
      <p className="micro text-danger">Something went wrong</p>
      <h1 className="mt-2 text-2xl font-semibold">This page could not load</h1>
      <p className="mt-2 text-sm text-muted">
        The data could not be fetched right now. Your saved feedback and action notes are safe. Please try again in a moment.
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <button type="button" onClick={reset} className="press inline-flex h-10 items-center rounded-full bg-cta px-5 text-sm font-semibold text-cta-ink hover:opacity-90">
          Try again
        </button>
        <Link href="/dashboard" className="inline-flex h-10 items-center rounded-full border border-line px-5 text-sm text-muted hover:text-ink">
          Go to Overview
        </Link>
      </div>
      {error.digest && <p className="mt-4 font-mono text-[11px] text-subtle">Reference: {error.digest}</p>}
    </div>
  );
}
