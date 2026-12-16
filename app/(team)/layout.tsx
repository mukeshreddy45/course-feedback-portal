// Shared frame for every team page (/dashboard/*, /data, /status):
// checks the login AND the staff list, then shows the sidebar.
import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { supabaseSession } from "@/lib/supabase/session";
import { EchoWordmark } from "@/components/EchoMark";
import ThemeToggle from "@/components/ThemeToggle";
import TeamNav from "@/components/dashboard/TeamNav";
import SignOutButton from "@/components/auth/SignOutButton";
import LiveRefresh from "@/components/dashboard/LiveRefresh";
import LavaBackdrop from "@/components/LavaBackdrop";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const sb = await supabaseSession();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) redirect("/login");

  // The staff table only returns a row to people who ARE on the staff list.
  const { data: me } = await sb.from("staff").select("full_name").eq("user_id", user.id).maybeSingle();
  const name = (me as { full_name: string } | null)?.full_name ?? null;

  if (!name) {
    return (
      <div className="grid min-h-dvh place-items-center px-5">
        <LavaBackdrop level="calm" />
        <div className="glass max-w-md rounded-[28px] border border-line p-8 text-center">
          <p className="micro">Access</p>
          <h1 className="mt-2 text-2xl font-semibold">Not on the staff list</h1>
          <p className="mt-2 text-sm text-muted">
            You are signed in as {user.email}, but this account has not been added to the team. Ask your admin to add you.
          </p>
          <div className="mt-5 flex justify-center">
            <SignOutButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1400px] flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:gap-8 lg:py-6">
      {/* Dashboards keep the backdrop still: lighter texture, no motion, numbers first. */}
      <LavaBackdrop level="still" area="team" />
      <aside className="flex flex-col gap-4 lg:glass lg:sticky lg:top-6 lg:h-[calc(100dvh-3rem)] lg:w-60 lg:shrink-0 lg:rounded-[24px] lg:border lg:border-line lg:p-4">
        <div className="flex items-center justify-between">
          <Link href="/dashboard" aria-label="Dashboard home">
            <EchoWordmark />
          </Link>
          <div className="lg:hidden">
            <ThemeToggle />
          </div>
        </div>
        <Suspense fallback={null}>
          <TeamNav />
        </Suspense>
        <div className="mt-auto hidden flex-col gap-3 border-t border-line pt-4 lg:flex">
          <ThemeToggle />
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{name}</p>
              <p className="truncate text-xs text-subtle">{user.email}</p>
            </div>
            <SignOutButton />
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 pb-10">
        {/* One live listener for every team page: new feedback refreshes the page you are on. */}
        <div className="mb-3 flex justify-end">
          <LiveRefresh />
        </div>
        {children}
      </main>
      <div className="flex items-center justify-between border-t border-line pt-3 text-xs text-subtle lg:hidden">
        <span className="truncate">{name}</span>
        <SignOutButton />
      </div>
    </div>
  );
}
