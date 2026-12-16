"use client";

// Friendly message for the learner pages if something fails unexpectedly.
import { useEffect } from "react";
import Link from "next/link";
import { EchoWordmark } from "@/components/EchoMark";
import LavaBackdrop from "@/components/LavaBackdrop";

export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <LavaBackdrop level="calm" />
      <div role="alert" className="glass w-full max-w-md rounded-[28px] border border-line p-8 text-center">
        <div className="flex justify-center"><EchoWordmark /></div>
        <h1 className="mt-5 text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted">Please try again. If you were submitting feedback, check whether it shows as Submitted before sending it again.</p>
        <div className="mt-5 flex justify-center gap-2">
          <button type="button" onClick={reset} className="press inline-flex h-10 items-center rounded-full bg-brand px-5 text-sm font-semibold text-on-brand hover:bg-brand-2">
            Try again
          </button>
          <Link href="/" className="inline-flex h-10 items-center rounded-full border border-line px-5 text-sm text-muted hover:text-ink">
            Back to the form
          </Link>
        </div>
      </div>
    </main>
  );
}
