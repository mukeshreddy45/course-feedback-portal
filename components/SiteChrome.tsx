import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import { EchoWordmark } from "@/components/EchoMark";

export function SiteHeader({ tagline, pill }: { tagline?: string; pill?: string }) {
  return (
    <header className="flex items-center justify-between gap-3">
      <Link href="/" aria-label="Echo home">
        <EchoWordmark />
      </Link>
      {tagline && <p className="hidden text-sm font-medium text-muted md:block">{tagline}</p>}
      <div className="flex items-center gap-2">
        {pill && <span className="micro glass hidden rounded-full px-3 py-1.5 text-[10px] text-muted sm:inline-block">{pill}</span>}
        <ThemeToggle />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="flex flex-col gap-2 pt-4 text-xs text-subtle sm:flex-row sm:items-center sm:justify-between">
      <span className="font-mono uppercase tracking-[0.14em]">© 2026 Techademy</span>
      <span className="font-mono uppercase tracking-[0.14em]">Echo · learner feedback</span>
    </footer>
  );
}
