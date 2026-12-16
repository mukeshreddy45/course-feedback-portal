// Shared rules for the learner feedback form.
// Used by the browser (instant hints) AND the server (final check), so the rules
// are written once and can never drift apart.
import { z } from "zod";

export const COMMENT_MAX = 1000;

/** Same cleaning rule as the historical import: remove all spaces, lowercase. */
export function normaliseEmail(value: string): string {
  return value.replace(/\s+/g, "").toLowerCase();
}

const email = z
  .string()
  .transform(normaliseEmail)
  .pipe(z.string().min(3, "Enter your registered email.").email("Enter a valid email address."));

const rating = z
  .number({ invalid_type_error: "Choose 1 to 5 stars." })
  .int()
  .min(1, "Choose 1 to 5 stars.")
  .max(5, "Choose 1 to 5 stars.");

const comment = z
  .string()
  .max(COMMENT_MAX, `Keep it under ${COMMENT_MAX} characters.`)
  .transform((s) => s.replace(/\s+/g, " ").trim())
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .optional();

export const lookupSchema = z.object({ email });

export const submitSchema = z.object({
  email,
  batchModuleId: z.number().int().positive(),
  teaching: rating,
  content: rating,
  pace: rating,
  overall: rating,
  liked: comment,
  improve: comment,
});

export type SubmitInput = z.input<typeof submitSchema>;

export const RATING_FIELDS = [
  { key: "teaching", label: "Teaching", hint: "How well did the trainer teach?" },
  { key: "content", label: "Content", hint: "How useful was the material?" },
  { key: "pace", label: "Pace", hint: "Was the speed right for you?" },
  { key: "overall", label: "Overall experience", hint: "Your overall rating for this module" },
] as const;

export type RatingKey = (typeof RATING_FIELDS)[number]["key"];

export const STAR_LABELS = ["", "Needs work", "Fair", "Okay", "Good", "Loved it"] as const;

// Quick-tap phrases, taken from the most common comments in past feedback.
export const LIKED_CHIPS = [
  "Clear explanations",
  "Live coding",
  "Real-world examples",
  "Interactive session",
  "Good notes and slides",
];
export const IMPROVE_CHIPS = [
  "More practice problems",
  "Share assignment solutions",
  "Session was too fast",
  "Audio was not clear",
  "Share recordings earlier",
  "Start on time",
];

/** What the browser receives about a learner: nothing beyond what the form needs. */
export type LearnerView = {
  firstName: string;
  name: string;
  batch: string;
  course: string;
  modules: { id: number; name: string; trainer: string; submitted: boolean }[];
};
