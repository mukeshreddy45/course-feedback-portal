// Shared building blocks for the team dashboards, in the house style:
// mono numbers, small capital labels, soft cards, consistent status colours.
import Link from "next/link";
import { RATE_BAND_INFO, RATING_BANDS, RATING_BAND_INFO, rateBand, ratingBand } from "@/lib/dashboard/severity";

export function PageHeader({
  title,
  accent,
  description,
  right,
}: {
  title: string;
  accent?: string;
  description?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          {title} {accent && <span className="font-normal text-subtle">{accent}</span>}
        </h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({ title, children, right, className = "" }: { title?: string; children: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-[20px] border border-line bg-surface p-5 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="micro">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "ok" | "warn" | "info" | "danger" }) {
  const color = tone ? { danger: "text-danger", warn: "text-warn", info: "text-info", ok: "text-ok" }[tone] : "text-ink";
  return (
    <div className="rounded-[20px] border border-line bg-surface p-4">
      <p className="micro">{label}</p>
      <p className={`mt-2 font-mono text-3xl tabular-nums tracking-tight ${color}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-subtle">{hint}</p>}
    </div>
  );
}

/** Rating to 2 decimals, or a dash when there is no data. */
export function fmt(n: number | string | null | undefined, digits = 2): string {
  if (n === null || n === undefined || n === "") return "—";
  const v = Number(n);
  return Number.isFinite(v) ? v.toFixed(digits) : "—";
}

/** Colour for an average rating, same bands as the badges: Critical red, Needs attention gold, Watch blue. */
export function ratingTone(n: number | string | null | undefined): "danger" | "warn" | "info" | undefined {
  if (n === null || n === undefined || n === "") return undefined;
  const v = Number(n);
  if (!Number.isFinite(v)) return undefined;
  if (v < RATING_BANDS.critical) return "danger";
  if (v < RATING_BANDS.attention) return "warn";
  if (v < RATING_BANDS.watch) return "info";
  return undefined;
}

export function Rating({ value }: { value: number | string | null | undefined }) {
  const tone = ratingTone(value);
  return (
    <span className={`font-mono tabular-nums ${tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : tone === "info" ? "text-info" : ""}`}>{fmt(value)}</span>
  );
}

export function Badge({ tone, children }: { tone: "danger" | "orange" | "warn" | "ok" | "info" | "neutral"; children: React.ReactNode }) {
  const styles = {
    danger: "bg-danger/12 text-danger",
    orange: "bg-orange/12 text-orange",
    warn: "bg-warn/12 text-warn",
    ok: "bg-ok/12 text-ok",
    info: "bg-info/12 text-info",
    neutral: "bg-surface-2 text-muted",
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${styles}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {children}
    </span>
  );
}

export function SmallSample({ n }: { n: number }) {
  return n > 0 && n < 10 ? <span className="ml-1.5 text-[11px] text-subtle" title="Fewer than 10 responses: treat with care">n={n}</span> : null;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-[20px] border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="font-semibold">{title}</p>
      {children && <p className="mt-1.5 text-sm text-muted">{children}</p>}
    </div>
  );
}

// The real database message goes to the server log only (it can name tables or columns);
// the person on the page gets a plain, friendly message.
export function ErrorBox({ message }: { message: string }) {
  console.error("Dashboard query failed:", message);
  return (
    <div role="alert" className="rounded-[20px] border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
      This view could not load its data right now. Please refresh the page in a moment.
    </div>
  );
}

export function Th({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return (
    <th scope="col" className={`whitespace-nowrap px-3 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-subtle ${right ? "text-right" : "text-left"}`}>
      {children}
    </th>
  );
}

export function Td({ children, right, mono }: { children: React.ReactNode; right?: boolean; mono?: boolean }) {
  return <td className={`px-3 py-2.5 align-top ${right ? "text-right" : ""} ${mono ? "font-mono tabular-nums" : ""}`}>{children}</td>;
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-[20px] border border-line bg-surface">
      <table className="w-full min-w-[640px] border-collapse text-sm [&_tbody_tr]:border-t [&_tbody_tr]:border-line [&_tbody_tr:hover]:bg-surface-2/60">
        {children}
      </table>
    </div>
  );
}

export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-brand-ink underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

/** Build a dashboard link that keeps the current filters. */
export function withParams(path: string, current: Record<string, string>, changes: Record<string, string | null> = {}) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...changes })) if (v) p.set(k, v);
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Severity badge for an average overall rating (uses lib/dashboard/severity.ts). */
export function RatingSeverity({ overall, responses }: { overall: number | string | null | undefined; responses: number }) {
  const band = ratingBand(overall, responses);
  if (band === "none") return null;
  const info = RATING_BAND_INFO[band];
  return <Badge tone={info.tone}>{info.label}</Badge>;
}

/** Severity badge for a response rate. "Low Response" keeps the brief's wording below 50%. */
export function RateSeverity({ rate }: { rate: number | string | null | undefined }) {
  const info = RATE_BAND_INFO[rateBand(rate)];
  return <Badge tone={info.tone}>{info.label}</Badge>;
}
