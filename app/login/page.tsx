import type { Metadata } from "next";
import LoginForm from "@/components/auth/LoginForm";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const metadata: Metadata = { title: "Team sign in · Echo", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  // Only allow redirects back into our own team pages.
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-4 sm:px-8 sm:py-5">
      <SiteHeader />
      <main className="grid flex-1 place-items-center py-8">
        <section className="w-full max-w-md rounded-[28px] border border-line bg-surface p-6 shadow-[0_18px_40px_-30px_rgba(0,0,0,0.45)] sm:p-8">
          <LoginForm next={safeNext} />
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
