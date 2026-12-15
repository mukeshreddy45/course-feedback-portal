"use client";

import { COMMENT_MAX } from "@/lib/feedback/schema";

// Optional comment with quick-tap phrases (taken from common past feedback).
export default function CommentBox({
  label,
  placeholder,
  chips,
  value,
  onChange,
  nudge,
}: {
  label: string;
  placeholder: string;
  chips: string[];
  value: string;
  onChange: (value: string) => void;
  nudge?: string | null;
}) {
  function addChip(chip: string) {
    if (value.toLowerCase().includes(chip.toLowerCase())) return;
    const base = value.trim();
    onChange(base ? `${base.replace(/[.,;]$/, "")}. ${chip}` : chip);
  }

  return (
    <div className="py-2">
      <label className="block rounded-2xl border border-line bg-surface-2 px-4 pb-2.5 pt-2 focus-within:border-brand">
        <span className="flex items-center justify-between">
          <span className="micro">
            {label} <span className="normal-case tracking-normal">(optional)</span>
          </span>
          <span className={`font-mono text-[11px] ${value.length > COMMENT_MAX ? "text-danger" : "text-subtle"}`}>
            {value.length}/{COMMENT_MAX}
          </span>
        </span>
        <textarea
          rows={3}
          value={value}
          maxLength={COMMENT_MAX + 50}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="mt-1 w-full resize-y bg-transparent text-base text-ink outline-none placeholder:text-subtle"
        />
      </label>
      {nudge && <p className="mt-1.5 px-1 text-xs text-warn">{nudge}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => addChip(chip)}
            className="rounded-full border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            + {chip}
          </button>
        ))}
      </div>
    </div>
  );
}
