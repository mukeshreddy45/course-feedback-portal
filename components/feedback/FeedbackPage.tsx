import HeroArt from "@/components/HeroArt";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import FeedbackApp from "@/components/feedback/FeedbackApp";

// Page layout shared by "/" and "/feedback": hero on the left, the form on the right.
// On phones the hero shrinks so the form is visible straight away.
export default function FeedbackPage({ presetModule }: { presetModule?: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-4 sm:px-8 sm:py-5">
      <SiteHeader />

      <main className="grid flex-1 items-start gap-5 py-5 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:gap-10 lg:py-8">
        <section className="dot-grid relative overflow-hidden rounded-[28px] border border-line bg-surface p-6 sm:p-10 lg:flex lg:min-h-[520px] lg:flex-col lg:justify-between">
          <div className="hidden justify-center pt-2 lg:flex">
            <HeroArt />
          </div>
          <div>
            <p className="micro">Course feedback · All batches</p>
            <h1 className="mt-2 text-3xl font-semibold leading-[1.05] tracking-[-0.035em] sm:text-5xl">
              Every voice, <br className="hidden sm:block" />
              <span className="font-serif font-normal italic text-brand-ink">counted.</span>
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
              Rate each module of your batch. Your trainers and the learner-success team read every response.
            </p>
          </div>
        </section>

        <section
          aria-label="Feedback form"
          className="rounded-[28px] border border-line bg-surface p-5 shadow-[0_18px_40px_-30px_rgba(0,0,0,0.45)] sm:p-8"
        >
          <FeedbackApp presetModule={presetModule} />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
