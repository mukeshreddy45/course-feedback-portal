// Severity bands for the Health panel and the badges in the dashboard tables.
// ONE place for every threshold: change a number here and every page follows.
// The brief's own lines stay exact: "Needs attention" below 3.0, "Low Response" below 50%.

export const RATING_BANDS = { critical: 2.5, attention: 3.0, watch: 3.5 } as const; // average overall, out of 5
export const RATE_BANDS = { critical: 30, low: 50, ok: 75 } as const; // response rate, %
export const MIN_SAMPLE = 5; // fewer responses than this: "Low sample", never Critical

export type RatingBand = "critical" | "attention" | "watch" | "good" | "sample" | "none";
export type RateBand = "critical" | "low" | "ok" | "good";
// Colours: Critical red, Needs attention / Low Response gold, Watch / OK blue, Good green. Never the brand orange.
export type Tone = "danger" | "orange" | "warn" | "info" | "ok" | "neutral";

export const RATING_BAND_INFO: Record<RatingBand, { label: string; tone: Tone; rule: string }> = {
  critical: { label: "Critical", tone: "danger", rule: `below ${RATING_BANDS.critical}` },
  attention: { label: "Needs attention", tone: "warn", rule: `${RATING_BANDS.critical} to ${RATING_BANDS.attention}` },
  watch: { label: "Watch", tone: "info", rule: `${RATING_BANDS.attention} to ${RATING_BANDS.watch}` },
  good: { label: "Good", tone: "ok", rule: `${RATING_BANDS.watch} and above` },
  sample: { label: "Low sample", tone: "neutral", rule: `fewer than ${MIN_SAMPLE} responses` },
  none: { label: "No responses", tone: "neutral", rule: "no feedback yet" },
};

export const RATE_BAND_INFO: Record<RateBand, { label: string; tone: Tone; rule: string }> = {
  critical: { label: "Critical", tone: "danger", rule: `below ${RATE_BANDS.critical}%` },
  low: { label: "Low Response", tone: "warn", rule: `${RATE_BANDS.critical}% to ${RATE_BANDS.low}%` },
  ok: { label: "OK", tone: "info", rule: `${RATE_BANDS.low}% to ${RATE_BANDS.ok}%` },
  good: { label: "Good", tone: "ok", rule: `${RATE_BANDS.ok}% and above` },
};

export const RATING_ORDER: RatingBand[] = ["critical", "attention", "watch", "good", "sample", "none"];
export const RATE_ORDER: RateBand[] = ["critical", "low", "ok", "good"];

export function ratingBand(overall: number | string | null | undefined, responses: number): RatingBand {
  if (!responses || overall === null || overall === undefined) return "none";
  if (responses < MIN_SAMPLE) return "sample";
  const v = Number(overall);
  if (v < RATING_BANDS.critical) return "critical";
  if (v < RATING_BANDS.attention) return "attention";
  if (v < RATING_BANDS.watch) return "watch";
  return "good";
}

export function rateBand(rate: number | string | null | undefined): RateBand {
  const v = Number(rate ?? 0);
  if (v < RATE_BANDS.critical) return "critical";
  if (v < RATE_BANDS.low) return "low";
  if (v < RATE_BANDS.ok) return "ok";
  return "good";
}

/** One row of dash_health(): a batch-module with its response rate and ratings. */
export type HealthRow = {
  batch_module_id: number; batch_code: string; course: string; module_id: number; module_name: string;
  trainer_id: number; trainer_name: string; learners: number; responders: number; rate: number;
  responses: number; teaching: number | null; content: number | null; pace: number | null; overall: number | null;
  low_teaching: number; low_content: number; low_pace: number; low_overall: number;
};

/** Band from a URL value like "rating-critical" or "rate-low"; null when absent or unknown. */
export function parseBand(v: string | undefined): { kind: "rating"; band: RatingBand } | { kind: "rate"; band: RateBand } | null {
  if (!v) return null;
  const [kind, band] = v.split("-");
  if (kind === "rating" && Object.prototype.hasOwnProperty.call(RATING_BAND_INFO, band)) return { kind, band: band as RatingBand };
  if (kind === "rate" && Object.prototype.hasOwnProperty.call(RATE_BAND_INFO, band)) return { kind, band: band as RateBand };
  return null;
}
