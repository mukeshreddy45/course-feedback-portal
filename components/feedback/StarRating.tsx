"use client";

import { useRef } from "react";
import { STAR_LABELS } from "@/lib/feedback/schema";

type Props = {
  label: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
  error?: string;
};

// 1-5 star input. Works with mouse, touch and keyboard (arrow keys), and is read
// correctly by screen readers (it is a radio group).
export default function StarRating({ label, hint, value, onChange, error }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = label.toLowerCase().replace(/\s+/g, "-");

  function onKey(e: React.KeyboardEvent, star: number) {
    let next = star;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = Math.min(5, star + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = Math.max(1, star - 1);
    else return;
    e.preventDefault();
    onChange(next);
    refs.current[next - 1]?.focus();
  }

  return (
    <div className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p id={`${id}-label`} className="text-sm font-semibold">
          {label}
        </p>
        <span className={`font-mono text-xs ${value ? "text-star" : "text-subtle"}`} aria-live="polite">
          {value ? `${value}/5 · ${STAR_LABELS[value]}` : "Not rated"}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-subtle">{hint}</p>
      <div role="radiogroup" aria-labelledby={`${id}-label`} className="mt-2 flex gap-1.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= value;
          return (
            <button
              key={star}
              ref={(el) => {
                refs.current[star - 1] = el;
              }}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} star${star > 1 ? "s" : ""}, ${STAR_LABELS[star]}`}
              tabIndex={value === star || (value === 0 && star === 1) ? 0 : -1}
              onClick={() => onChange(star)}
              onKeyDown={(e) => onKey(e, star)}
              className={`grid h-11 w-11 place-items-center rounded-xl transition-colors duration-150 hover:bg-brand-dim ${
                filled ? "text-star" : "text-line-strong hover:text-star"
              }`}
            >
              {/* The star just tapped pops once (remounting only the icon keeps keyboard focus). */}
              <svg
                key={star === value ? `on-${value}` : "off"}
                className={star === value ? "pop" : undefined}
                viewBox="0 0 24 24"
                width="26"
                height="26"
                aria-hidden="true"
              >
                <path
                  d="M12 2.8l2.85 5.78 6.38.93-4.61 4.5 1.09 6.35L12 17.36l-5.71 3 1.09-6.35-4.61-4.5 6.38-.93z"
                  fill={filled ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          );
        })}
      </div>
      {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
    </div>
  );
}
