// Programme health on the Overview: every batch-module sorted into severity bands
// for its overall rating and its response rate, the rating with the most 1–2 star
// answers, and the most urgent batch-modules. Respects the dashboard filters.
// Clicking a band opens Batch comparison showing only those batch-modules.
import Link from "next/link";
import {
  RATE_BAND_INFO, RATE_ORDER, RATING_BAND_INFO, RATING_ORDER, rateBand, ratingBand,
  type HealthRow, type RateBand, type RatingBand, type Tone,
} from "@/lib/dashboard/severity";
import { Badge, Card, fmt, withParams } from "@/components/dashboard/ui";

const BAR: Record<Tone, string> = {
  danger: "bg-danger",
  orange: "bg-orange",
  warn: "bg-warn",
  info: "bg-info",
  ok: "bg-ok",
  neutral: "bg-line-strong",
};

const pct = (n: number, total: number) => (total ? (100 * n) / total : 0);

export default function HealthPanel({ rows, current }: { rows: HealthRow[]; current: Record<string, string> }) {
  const total = rows.length;
  if (!total) return null;

  const ratingCounts = new Map<RatingBand, number>();
  const rateCounts = new Map<RateBand, number>();
  for (const r of rows) {
    const rb = ratingBand(r.overall, r.responses);
    ratingCounts.set(rb, (ratingCounts.get(rb) ?? 0) + 1);
    const tb = rateBand(r.rate);
    rateCounts.set(tb, (rateCounts.get(tb) ?? 0) + 1);
  }

  const answers = rows.reduce((s, r) => s + r.responses, 0);
  const fields = [
    { label: "Pace", low: rows.reduce((s, r) => s + r.low_pace, 0) },
    { label: "Content", low: rows.reduce((s, r) => s + r.low_content, 0) },
    { label: "Teaching", low: rows.reduce((s, r) => s + r.low_teaching, 0) },
    { label: "Overall", low: rows.reduce((s, r) => s + r.low_overall, 0) },
  ]
    .map((f) => ({ ...f, share: pct(f.low, answers) }))
    .sort((a, b) => b.share - a.share);
  const maxShare = Math.max(...fields.map((f) => f.share), 0.0001);

  const urgent = rows
    .filter((r) => ["critical", "attention"].includes(ratingBand(r.overall, r.responses)))
    .sort((a, b) => Number(a.overall) - Number(b.overall))
    .slice(0, 5);

  const link = (band: string) => withParams("/dashboard/batches", current, { band });

  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card title="Programme health" right={<span className="text-xs text-subtle">{total} batch-modules · click a band to see them</span>}>
        <BandBar
          title="Overall rating"
          total={total}
          items={RATING_ORDER.filter((b) => ratingCounts.get(b)).map((b) => ({
            key: b, n: ratingCounts.get(b)!, ...RATING_BAND_INFO[b], href: link(`rating-${b}`),
          }))}
        />
        <div className="mt-5">
          <BandBar
            title="Response rate"
            total={total}
            items={RATE_ORDER.filter((b) => rateCounts.get(b)).map((b) => ({
              key: b, n: rateCounts.get(b)!, ...RATE_BAND_INFO[b], href: link(`rate-${b}`),
            }))}
          />
        </div>
      </Card>

      <div className="flex flex-col gap-4">
        <Card title="Weakest rating" right={<span className="text-xs text-subtle">share of 1–2★ answers</span>}>
          <div className="flex flex-col gap-2.5">
            {fields.map((f, i) => (
              <div key={f.label} className="grid grid-cols-[72px_1fr_56px] items-center gap-3 text-sm">
                <span className={i === 0 ? "font-semibold" : ""}>{f.label}</span>
                <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                  <div
                    className={`h-full rounded-full ${i === 0 ? "bg-danger" : f.share >= 5 ? "bg-orange" : "bg-ok"}`}
                    style={{ width: `${(100 * f.share) / maxShare}%` }}
                  />
                </div>
                <span className={`text-right font-mono tabular-nums ${i === 0 ? "font-semibold" : ""}`}>{f.share.toFixed(1)}%</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-subtle">{fields[0].low} of {answers} {fields[0].label.toLowerCase()} ratings were 1 or 2 stars.</p>
        </Card>

        <Card title="Most urgent" right={<Link href={withParams("/dashboard/attention", current)} className="text-xs text-brand-ink hover:underline">Needs attention →</Link>}>
          {urgent.length ? (
            <ul className="divide-y divide-line">
              {urgent.map((r) => {
                const info = RATING_BAND_INFO[ratingBand(r.overall, r.responses)];
                return (
                  <li key={r.batch_module_id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-medium">{r.module_name}</span> <span className="font-mono text-xs text-subtle">· {r.batch_code}</span>
                      <span className="block truncate text-xs text-subtle">{r.trainer_name} · {r.responses} responses</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-mono tabular-nums">{fmt(r.overall)}</span>
                      <Badge tone={info.tone}>{info.label}</Badge>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">No batch-module is below 3.0 for these filters.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function BandBar({
  title,
  total,
  items,
}: {
  title: string;
  total: number;
  items: { key: string; n: number; label: string; tone: Tone; rule: string; href: string }[];
}) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{title}</p>
      <div className="flex h-3 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${title}: ${items.map((i) => `${i.label} ${i.n}`).join(", ")}`}>
        {items.map((i) => (
          <Link key={i.key} href={i.href} className={`${BAR[i.tone]} h-full transition-opacity hover:opacity-80`} style={{ width: `${pct(i.n, total)}%` }} aria-label={`${i.label}: ${i.n}`} />
        ))}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
        {items.map((i) => (
          <Link key={i.key} href={i.href} className="group rounded-lg px-1 py-0.5 text-xs hover:bg-surface-2" title={i.rule}>
            <span className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-sm ${BAR[i.tone]}`} aria-hidden="true" />
              <span className="text-muted group-hover:text-ink">{i.label}</span>
            </span>
            <span className="ml-3.5 font-mono tabular-nums">
              {i.n} · {pct(i.n, total).toFixed(1)}%
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
