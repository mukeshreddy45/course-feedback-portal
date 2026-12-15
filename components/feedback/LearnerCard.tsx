import type { LearnerView } from "@/lib/feedback/schema";

// Shows who is giving feedback, and how many modules they have rated so far.
export default function LearnerCard({ view, onReset }: { view: LearnerView; onReset: () => void }) {
  const done = view.modules.filter((m) => m.submitted).length;
  const total = view.modules.length;
  const initials = view.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="rounded-2xl border border-line bg-surface-2 p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-dim font-mono text-sm font-semibold text-brand-ink">
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{view.name}</p>
          <p className="truncate text-xs text-muted">
            <span className="font-mono">{view.batch}</span> · {view.course}
          </p>
        </div>
        <button type="button" onClick={onReset} className="shrink-0 text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
          Not you?
        </button>
      </div>
      <div className="mt-3">
        <div className="flex justify-between text-xs text-muted">
          <span>Modules rated</span>
          <span className="font-mono tabular-nums">
            {done} of {total}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div className="h-full rounded-full bg-ok transition-all duration-500" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
      </div>
    </div>
  );
}
