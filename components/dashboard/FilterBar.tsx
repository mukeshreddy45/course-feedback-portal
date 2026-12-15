"use client";

import { useRouter, usePathname } from "next/navigation";
import { useTransition } from "react";
import type { FilterOptions } from "@/lib/dashboard/filters";

// Course, batch, trainer and date-range filters. They are stored in the page
// address, so they stay when you switch pages and a filtered view can be shared.
export default function FilterBar({
  options,
  current,
  hideTrainer = false,
  hideDates = false,
}: {
  options: FilterOptions;
  current: Record<string, string>;
  hideTrainer?: boolean;
  hideDates?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  const course = current.course ?? "";
  const batch = current.batch ?? "";
  const trainer = current.trainer ?? "";

  // Cascading choices: picking a course narrows the batches and trainers.
  const batches = options.batches.filter((b) => !course || b.course === course);
  const trainers = options.trainers.filter(
    (t) => (!course || t.courses.includes(course)) && (!batch || t.batches.includes(batch)),
  );

  function update(changes: Record<string, string>) {
    const next = { ...current, ...changes };
    if (changes.course !== undefined) {
      if (next.batch && !options.batches.some((b) => b.code === next.batch && (!next.course || b.course === next.course))) delete next.batch;
    }
    if (!hideTrainer && (changes.course !== undefined || changes.batch !== undefined) && next.trainer) {
      const t = options.trainers.find((x) => String(x.id) === next.trainer);
      const fits = t && (!next.course || t.courses.includes(next.course)) && (!next.batch || t.batches.includes(next.batch));
      if (!fits) delete next.trainer;
    }
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(next)) if (v) params.set(k, v);
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  const hasFilters = Boolean(course || batch || (!hideTrainer && trainer) || current.from || current.to);
  const select =
    "h-10 min-w-0 rounded-full border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand";

  return (
    <div
      className={`flex flex-wrap items-center gap-2 rounded-[20px] border border-line bg-surface-2/60 p-2 transition-opacity ${pending ? "opacity-60" : ""}`}
      role="search"
      aria-label="Dashboard filters"
    >
      <select aria-label="Course" value={course} onChange={(e) => update({ course: e.target.value })} className={select}>
        <option value="">All courses</option>
        {options.courses.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <select aria-label="Batch" value={batch} onChange={(e) => update({ batch: e.target.value })} className={select}>
        <option value="">All batches</option>
        {batches.map((b) => (
          <option key={b.code} value={b.code}>
            {b.code}
          </option>
        ))}
      </select>
      {!hideTrainer && (
        <select aria-label="Trainer" value={trainer} onChange={(e) => update({ trainer: e.target.value })} className={select}>
          <option value="">All trainers</option>
          {trainers.map((t) => (
            <option key={t.id} value={String(t.id)}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      {!hideDates && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label="From date"
            value={current.from ?? ""}
            max={current.to || undefined}
            onChange={(e) => update({ from: e.target.value })}
            className={`${select} font-mono text-xs`}
          />
          <span className="text-xs text-subtle">to</span>
          <input
            type="date"
            aria-label="To date"
            value={current.to ?? ""}
            min={current.from || undefined}
            onChange={(e) => update({ to: e.target.value })}
            className={`${select} font-mono text-xs`}
          />
        </div>
      )}
      {hasFilters && (
        <button
          type="button"
          onClick={() => update({ course: "", batch: "", trainer: hideTrainer ? current.trainer ?? "" : "", from: "", to: "" })}
          className="h-10 rounded-full px-3 text-sm text-muted hover:text-ink"
        >
          Clear
        </button>
      )}
    </div>
  );
}
