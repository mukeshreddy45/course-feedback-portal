import HeroArt from "@/components/HeroArt";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

type Action = {
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  href?: string; // set once the page exists
  stage: string; // which build stage adds the page
  primary?: boolean;
};

const ACTIONS: Action[] = [
  {
    eyebrow: "For learners",
    title: "Give feedback",
    body: "Rate the modules of your batch in under a minute. All you need is your registered email.",
    cta: "Start feedback",
    stage: "Stage 5",
    primary: true,
  },
  {
    eyebrow: "For the team",
    title: "Team login",
    body: "Live dashboards for every course, batch, module and trainer, plus pending follow-ups.",
    cta: "Sign in",
    stage: "Stage 6",
  },
];

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function ActionCard({ a }: { a: Action }) {
  const button = a.primary
    ? "bg-cta text-cta-ink"
    : "border border-line-strong text-ink";
  const live = Boolean(a.href);

  return (
    <div className="rounded-[22px] border border-line bg-surface p-6 shadow-[0_18px_40px_-30px_rgba(0,0,0,0.45)]">
      <p className="micro">{a.eyebrow}</p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight">{a.title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">{a.body}</p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {live ? (
          <a
            href={a.href}
            className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-semibold transition-opacity hover:opacity-90 ${button}`}
          >
            {a.cta}
            <Arrow />
          </a>
        ) : (
          <>
            <span
              aria-disabled="true"
              className={`inline-flex h-11 cursor-not-allowed items-center gap-2 whitespace-nowrap rounded-full px-5 text-sm font-semibold opacity-40 ${button}`}
            >
              {a.cta}
              <Arrow />
            </span>
            <span className="whitespace-nowrap rounded-full bg-brand-dim px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-brand-ink">
              Opens in {a.stage}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 py-5 sm:px-8">
      <SiteHeader />

      <main className="grid flex-1 items-center gap-6 py-8 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
        <section className="dot-grid relative flex min-h-[420px] flex-col justify-between overflow-hidden rounded-[28px] border border-line bg-surface p-7 sm:p-10">
          <div className="flex justify-center pt-2">
            <HeroArt />
          </div>
          <div>
            <p className="micro">Course feedback · All batches</p>
            <h1 className="mt-3 text-4xl font-semibold leading-[1.05] tracking-[-0.035em] sm:text-5xl">
              Every voice,
              <br />
              <span className="font-serif font-normal italic text-brand-ink">counted.</span>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
              Learners rate each module. The team sees how every course, batch, module and
              trainer is doing, live.
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4" aria-label="Get started">
          {ACTIONS.map((a) => (
            <ActionCard key={a.title} a={a} />
          ))}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
