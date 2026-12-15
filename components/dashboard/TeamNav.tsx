"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const GROUPS = [
  {
    title: "Dashboards",
    items: [
      { href: "/dashboard", label: "Overview" },
      { href: "/dashboard/batches", label: "Batch comparison" },
      { href: "/dashboard/pending", label: "Pending feedback" },
      { href: "/dashboard/modules", label: "Module across batches" },
      { href: "/dashboard/trainers", label: "Trainer profile" },
      { href: "/dashboard/attention", label: "Needs attention" },
    ],
  },
  {
    title: "Data",
    items: [
      { href: "/data", label: "Data tables" },
      { href: "/status", label: "System status" },
    ],
  },
];

// Keep the four shared filters when moving between pages.
const KEEP = ["course", "batch", "trainer", "from", "to"];

export default function TeamNav() {
  const pathname = usePathname();
  const sp = useSearchParams();
  const qs = new URLSearchParams();
  for (const k of KEEP) {
    const v = sp.get(k);
    if (v) qs.set(k, v);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  return (
    <nav aria-label="Team pages" className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-5 lg:overflow-visible">
      {GROUPS.map((g) => (
        <div key={g.title} className="flex gap-1 lg:flex-col">
          <p className="micro hidden px-3 pb-1 lg:block">{g.title}</p>
          {g.items.map((item) => {
            const active = item.href === "/dashboard" ? pathname === "/dashboard" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href.startsWith("/dashboard") ? item.href + suffix : item.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-3 py-2 text-sm transition-colors ${
                  active ? "bg-cta font-semibold text-cta-ink" : "text-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
