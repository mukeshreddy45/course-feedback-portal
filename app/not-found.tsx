// Custom "page not found" in the Echo style.
import Link from "next/link";
import { EchoWordmark } from "@/components/EchoMark";
import LavaBackdrop from "@/components/LavaBackdrop";

export const metadata = { title: "Page not found · Echo" };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <LavaBackdrop level="calm" />
      <div className="glass w-full max-w-md rounded-[28px] border border-line p-8 text-center">
        <div className="flex justify-center"><EchoWordmark /></div>
        <p className="micro mt-6">Error 404</p>
        <h1 className="mt-2 text-2xl font-semibold">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-sm text-muted">The link may be mistyped or out of date.</p>
        <div className="mt-5 flex justify-center">
          <Link href="/" className="press inline-flex h-10 items-center rounded-full bg-brand px-5 text-sm font-semibold text-on-brand hover:bg-brand-2">
            Give feedback
          </Link>
        </div>
      </div>
    </main>
  );
}
