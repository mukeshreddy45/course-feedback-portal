"use client";

import type { LearnerView } from "@/lib/feedback/schema";

// Dropdown with only the learner's own modules. Rated ones are shown but locked.
// Choosing a module fills in its trainer automatically.
export default function ModuleSelect({
  modules,
  value,
  onChange,
}: {
  modules: LearnerView["modules"];
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const selected = modules.find((m) => m.id === value) ?? null;

  return (
    <div>
      <label className="block rounded-2xl border border-line bg-surface-solid/70 px-4 pb-2.5 pt-2 transition-colors focus-within:border-brand focus-within:ring-4 focus-within:ring-brand-dim">
        <span className="micro block">Pick a module</span>
        <select
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
          className="mt-1 w-full cursor-pointer bg-transparent text-base text-ink outline-none"
        >
          <option value="">Choose a module…</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id} disabled={m.submitted}>
              {m.name}
              {m.submitted ? " · Submitted" : ""}
            </option>
          ))}
        </select>
      </label>

      <div className="mt-2 flex items-center gap-2 px-1 text-sm" aria-live="polite">
        <span className="micro">Your trainer</span>
        <span className={selected ? "font-medium" : "text-subtle"}>{selected ? selected.trainer : "Shown after you pick a module"}</span>
      </div>

      {modules.some((m) => m.submitted) && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Already submitted">
          {modules
            .filter((m) => m.submitted)
            .map((m) => (
              <li key={m.id} className="inline-flex items-center gap-1.5 rounded-full bg-ok/12 px-2.5 py-1 text-xs text-ok">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                  <path d="M5 12l5 5L20 7" />
                </svg>
                {m.name} · Submitted
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
