"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import EmailStep from "@/components/feedback/EmailStep";
import LearnerCard from "@/components/feedback/LearnerCard";
import ModuleSelect from "@/components/feedback/ModuleSelect";
import StarRating from "@/components/feedback/StarRating";
import CommentBox from "@/components/feedback/CommentBox";
import ThankYou from "@/components/feedback/ThankYou";
import LavaBackdrop from "@/components/LavaBackdrop";
import { Notice, PrimaryButton } from "@/components/feedback/ui";
import {
  COMMENT_MAX,
  IMPROVE_CHIPS,
  LIKED_CHIPS,
  RATING_FIELDS,
  type LearnerView,
  type RatingKey,
} from "@/lib/feedback/schema";

type Step = "email" | "form" | "thanks";
const EMPTY_RATINGS: Record<RatingKey, number> = { teaching: 0, content: 0, pace: 0, overall: 0 };

const moduleKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The whole learner flow: email -> module + ratings -> thank you. */
export default function FeedbackApp({ presetModule }: { presetModule?: string }) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [view, setView] = useState<LearnerView | null>(null);
  const [moduleId, setModuleId] = useState<number | null>(null);
  const [ratings, setRatings] = useState(EMPTY_RATINGS);
  const [liked, setLiked] = useState("");
  const [improve, setImprove] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMissing, setShowMissing] = useState(false);
  const [shakeN, setShakeN] = useState(0); // bumps on a blocked send, so the ratings shake once
  const [ratedModule, setRatedModule] = useState("");
  const topRef = useRef<HTMLDivElement>(null);

  const firstRender = useRef(true);
  useEffect(() => {
    // Bring the form into view when the step changes (not on first load).
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step]);

  const open = useMemo(() => (view ? view.modules.filter((m) => !m.submitted) : []), [view]);
  const missing = RATING_FIELDS.filter((f) => !ratings[f.key]).map((f) => f.label);
  const tooLong = liked.length > COMMENT_MAX || improve.length > COMMENT_MAX;
  const ready = moduleId !== null && missing.length === 0 && !tooLong;

  function resetForm() {
    setRatings(EMPTY_RATINGS);
    setLiked("");
    setImprove("");
    setShowMissing(false);
    setError(null);
  }

  function chooseDefaultModule(v: LearnerView) {
    const left = v.modules.filter((m) => !m.submitted);
    const preset = presetModule ? left.find((m) => moduleKey(m.name) === moduleKey(presetModule)) : undefined;
    setModuleId(preset?.id ?? (left.length === 1 ? left[0].id : null));
  }

  async function lookup(value: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/learner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      setEmail(value);
      setView(data as LearnerView);
      chooseDefaultModule(data as LearnerView);
      resetForm();
      setStep("form");
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!ready) {
      setShowMissing(true);
      setShakeN((n) => n + 1);
      return;
    }
    if (busy) return; // double-tap protection
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, batchModuleId: moduleId, ...ratings, liked, improve }),
      });
      const data = await res.json();
      if (data.view) setView(data.view as LearnerView);
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        if (res.status === 409) setModuleId(null);
        return;
      }
      setRatedModule(view?.modules.find((m) => m.id === moduleId)?.name ?? "this module");
      setStep("thanks");
    } catch {
      setError("Could not reach the server. Your feedback was not sent, so please try again.");
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    // Clears everything, so the next person on a shared phone sees a fresh form.
    setStep("email");
    setEmail("");
    setView(null);
    setModuleId(null);
    resetForm();
  }

  return (
    <div ref={topRef} className="scroll-mt-6">
      {/* Backdrop motion follows the step: a spark on arrival, calm while rating, one glow to say thanks. */}
      <LavaBackdrop level={step === "email" ? "spark" : step === "form" ? "calm" : "once"} />
      {step === "email" && <EmailStep busy={busy} error={error} onSubmit={lookup} />}

      {step === "form" && view && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex flex-col gap-4"
        >
          <div>
            <p className="micro">Step 2 of 2</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight">Hi {view.firstName}</h2>
          </div>

          <LearnerCard view={view} onReset={startOver} />

          {open.length === 0 ? (
            <Notice tone="info">You&apos;ve already rated every module of your batch. Thank you!</Notice>
          ) : (
            <>
              <ModuleSelect
                modules={view.modules}
                value={moduleId}
                onChange={(id) => {
                  setModuleId(id);
                  setError(null);
                }}
              />
              {showMissing && moduleId === null && <p className="-mt-2 px-1 text-xs text-danger">Choose a module.</p>}

              <div key={shakeN} className={shakeN ? "shake" : undefined}>
              <fieldset className="divide-y divide-line rounded-2xl border border-line bg-surface-solid/40 px-4">
                <legend className="sr-only">Ratings</legend>
                {RATING_FIELDS.map((f) => (
                  <StarRating
                    key={f.key}
                    label={f.label}
                    hint={f.hint}
                    value={ratings[f.key]}
                    onChange={(v) => setRatings((r) => ({ ...r, [f.key]: v }))}
                    error={showMissing && !ratings[f.key] ? "Choose 1 to 5 stars." : undefined}
                  />
                ))}
              </fieldset>
              <p className="mt-1.5 px-1 text-xs text-subtle">1 = needs work · 5 = loved it</p>
              </div>

              <CommentBox
                label="What did you like?"
                placeholder="e.g. the live coding examples"
                chips={LIKED_CHIPS}
                value={liked}
                onChange={setLiked}
              />
              <CommentBox
                label="What can be improved?"
                placeholder="e.g. more practice problems"
                chips={IMPROVE_CHIPS}
                value={improve}
                onChange={setImprove}
                nudge={
                  ratings.overall > 0 && ratings.overall <= 2 && improve.trim() === ""
                    ? "Tell us what went wrong. It helps us fix it."
                    : null
                }
              />

              {error && <Notice tone="error">{error}</Notice>}

              <div className="sticky bottom-3 z-10">
                <PrimaryButton busy={busy}>{busy ? "Sending…" : "Send my feedback"}</PrimaryButton>
              </div>
              {!ready && (
                <p className={`-mt-2 text-center text-xs ${showMissing ? "text-danger" : "text-subtle"}`}>
                  {moduleId === null
                    ? "Pick a module, then rate all four."
                    : missing.length
                      ? showMissing
                        ? "Rate all four to send your feedback."
                        : `Still to rate: ${missing.join(", ")}`
                      : "Shorten your comment to submit."}
                </p>
              )}
            </>
          )}
        </form>
      )}

      {step === "thanks" && view && (
        <ThankYou
          view={view}
          ratedModule={ratedModule}
          onNext={(id) => {
            setModuleId(id);
            resetForm();
            setStep("form");
          }}
          onFinish={startOver}
        />
      )}
    </div>
  );
}
