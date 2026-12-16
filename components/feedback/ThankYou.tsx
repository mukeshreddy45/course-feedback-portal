"use client";

import type { LearnerView } from "@/lib/feedback/schema";
import { PrimaryButton } from "@/components/feedback/ui";

// Shown after a successful submission.
export default function ThankYou({
  view,
  ratedModule,
  onNext,
  onFinish,
}: {
  view: LearnerView;
  ratedModule: string;
  onNext: (id: number) => void;
  onFinish: () => void;
}) {
  const next = view.modules.find((m) => !m.submitted) ?? null;
  const done = view.modules.filter((m) => m.submitted).length;

  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center" role="status">
      <span className="rise grid h-14 w-14 place-items-center rounded-2xl bg-ok/15 text-ok">
        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path className="draw" d="M5 12l5 5L20 7" />
        </svg>
      </span>
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Thank you, {view.firstName}!</h2>
        <p className="mt-1.5 text-sm text-muted">
          Your feedback for <span className="font-medium text-ink">{ratedModule}</span> is saved.
        </p>
        <p className="mt-2 text-xs text-subtle">
          <span className="font-mono text-ok">
            {done} of {view.modules.length}
          </span>{" "}
          modules done
        </p>
      </div>

      {next ? (
        <div className="w-full max-w-xs">
          <PrimaryButton type="button" onClick={() => onNext(next.id)}>
            Rate {next.name} next
          </PrimaryButton>
          <button type="button" onClick={onFinish} className="mt-3 text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
            I&apos;m done for now
          </button>
        </div>
      ) : (
        <div className="w-full max-w-xs">
          <p className="mb-4 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">
            You&apos;ve rated all {view.modules.length} modules of {view.batch}.
          </p>
          <PrimaryButton type="button" onClick={onFinish}>
            Finish
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}
