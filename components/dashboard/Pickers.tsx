"use client";

import { useRouter, usePathname } from "next/navigation";
import { useState, useTransition } from "react";

const selectCls =
  "h-10 min-w-0 rounded-full border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand";

function useParamSetter(current: Record<string, string>) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  function set(changes: Record<string, string>) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...current, ...changes })) if (v) p.set(k, v);
    startTransition(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
  }
  return { set, pending };
}

/** Pending page: choose a batch, then one of its modules. */
export function BatchModulePicker({
  current,
  options,
  selected,
}: {
  current: Record<string, string>;
  options: { id: number; batch: string; module: string; trainer: string }[];
  selected: number | null;
}) {
  const { set, pending } = useParamSetter(current);
  const selectedBatch = options.find((o) => o.id === selected)?.batch ?? "";
  const [batch, setBatch] = useState(selectedBatch);
  const batches = [...new Set(options.map((o) => o.batch))];
  const modules = options.filter((o) => o.batch === batch);

  return (
    <div className={`flex flex-wrap items-center gap-2 ${pending ? "opacity-60" : ""}`}>
      <select
        aria-label="Batch"
        className={selectCls}
        value={batch}
        onChange={(e) => {
          setBatch(e.target.value);
          const firstModule = options.find((o) => o.batch === e.target.value);
          if (firstModule) set({ bm: String(firstModule.id) });
        }}
      >
        <option value="">Choose a batch…</option>
        {batches.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>
      <select
        aria-label="Module"
        className={selectCls}
        value={selected && modules.some((m) => m.id === selected) ? String(selected) : ""}
        disabled={!batch}
        onChange={(e) => set({ bm: e.target.value })}
      >
        <option value="">Choose a module…</option>
        {modules.map((m) => (
          <option key={m.id} value={String(m.id)}>
            {m.module} · {m.trainer}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Generic single picker that writes one URL parameter (module, trainer…). */
export function ParamPicker({
  current,
  param,
  label,
  options,
  value,
}: {
  current: Record<string, string>;
  param: string;
  label: string;
  options: { value: string; label: string }[];
  value: string;
}) {
  const { set, pending } = useParamSetter(current);
  return (
    <select
      aria-label={label}
      className={`${selectCls} ${pending ? "opacity-60" : ""}`}
      value={value}
      onChange={(e) => set({ [param]: e.target.value })}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Copies text (a phone number, a reminder link) to the clipboard. */
export function CopyButton({ text, label = "Copy", copied = "Copied" }: { text: string; label?: string; copied?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard not available: nothing to do */
        }
      }}
      className={`press inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
        done ? "border-ok/40 text-ok" : "border-line text-muted hover:border-line-strong hover:text-ink"
      }`}
    >
      {done && (
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path className="draw" d="M5 12l5 5L20 7" />
        </svg>
      )}
      {done ? copied : label}
    </button>
  );
}

/** Copies a module-only reminder link for WhatsApp (no personal data in the link). */
export function ReminderLinkButton({ module }: { module: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        const url = `${window.location.origin}/feedback?module=${encodeURIComponent(module)}`;
        const text = `Hi! Please share your feedback for ${module}. It takes under a minute: ${url}`;
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          /* ignore */
        }
      }}
      className="inline-flex h-10 items-center gap-2 rounded-full bg-cta px-4 text-sm font-semibold text-cta-ink hover:opacity-90"
    >
      {done ? "Reminder copied ✓" : "Copy reminder message"}
    </button>
  );
}
