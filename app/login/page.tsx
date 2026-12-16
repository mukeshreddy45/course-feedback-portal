import type { Metadata } from "next";
import LoginForm from "@/components/auth/LoginForm";
import LavaBackdrop from "@/components/LavaBackdrop";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const metadata: Metadata = { title: "Team sign in · Echo", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  // Only allow redirects back into our own team pages.
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-4 sm:px-8 sm:py-5">
      <LavaBackdrop level="full" />
      <SiteHeader tagline="Feedback that shapes learning" />
      <main className="grid flex-1 items-center gap-8 py-8 lg:grid-cols-[1fr_minmax(0,420px)] lg:gap-14">
        <section>
          <p className="micro">Techademy · learner success</p>
          <h1 className="mt-3 text-4xl font-semibold leading-[1.02] tracking-[-0.04em] sm:text-6xl">
            Your voice.
            <br />
            <span className="font-normal text-subtle">Better classes.</span>
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted sm:text-base">
            Every batch, module and trainer in one view. Act while the course is live.
          </p>
        </section>
        <section className="glass w-full rounded-[28px] border border-line p-6 sm:p-8">
          <LoginForm next={safeNext} />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
