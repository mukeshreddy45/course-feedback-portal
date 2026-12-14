import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import { EchoWordmark } from "@/components/EchoMark";

export function SiteHeader() {
  return (
    <header className="flex items-center justify-between">
      <Link href="/" aria-label="Echo home">
        <EchoWordmark />
      </Link>
      <ThemeToggle />
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="flex flex-col gap-2 border-t border-line pt-4 text-xs text-subtle sm:flex-row sm:items-center sm:justify-between">
      <span className="font-mono uppercase tracking-[0.14em]">© 2026 Techademy</span>
      <span>Echo by Techademy · for every learner&apos;s voice</span>
    </footer>
  );
}
