import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import FeedbackApp from "@/components/feedback/FeedbackApp";

// Page layout shared by "/" and "/feedback": headline on the left, the form in a glass card on the right.
// The lava backdrop sits behind everything (rendered by FeedbackApp, so its motion follows the step).
// On phones the headline lives inside the first step, so the form is visible straight away.
export default function FeedbackPage({ presetModule }: { presetModule?: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-4 sm:px-8 sm:py-5">
      <SiteHeader tagline="Feedback that shapes learning" pill="2-min feedback" />

      <main className="grid flex-1 items-start gap-6 py-5 lg:grid-cols-[1fr_minmax(0,460px)] lg:items-center lg:gap-14 lg:py-8">
        <section className="hidden lg:block">
          <p className="micro">Techademy · learner feedback</p>
          <h1 className="mt-3 text-6xl font-semibold leading-[1.02] tracking-[-0.04em]">
            Your voice.
            <br />
            <span className="font-normal text-subtle">Better classes.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted">
            Rate your modules in two minutes. Your trainers use it to shape what comes next.
          </p>
        </section>

        <section aria-label="Feedback form" className="glass rounded-[28px] border border-line p-5 sm:p-8">
          <FeedbackApp presetModule={presetModule} />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
