"use client";

import { useEffect, useState } from "react";

type Pref = "light" | "dark" | "system";

const OPTIONS: { value: Pref; label: string; icon: React.ReactNode }[] = [
  {
    value: "light",
    label: "Light theme",
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    ),
  },
  {
    value: "dark",
    label: "Dark theme",
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    ),
  },
  {
    value: "system",
    label: "Match my device",
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </svg>
    ),
  },
];

function apply(pref: Pref) {
  const dark =
    pref === "dark" ||
    (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.themePref = pref;
}

export default function ThemeToggle() {
  const [pref, setPref] = useState<Pref>("system");

  useEffect(() => {
    const current = (document.documentElement.dataset.themePref as Pref) || "system";
    setPref(current);

    // Follow the device when "system" is chosen and the device theme changes.
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if ((document.documentElement.dataset.themePref as Pref) === "system") apply("system");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function choose(next: Pref) {
    setPref(next);
    apply(next);
    try {
      localStorage.setItem("echo-theme", next);
    } catch {
      /* storage can be unavailable (private mode); the choice still applies for this visit */
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className="glass flex items-center gap-0.5 rounded-full border border-line p-1"
    >
      {OPTIONS.map((o) => {
        const active = pref === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            title={o.label}
            onClick={() => choose(o.value)}
            className={`press grid h-7 w-7 place-items-center rounded-full transition-colors duration-150 ${
              active ? "bg-surface-solid text-brand-ink shadow-[0_1px_3px_rgba(11,14,36,0.12)]" : "text-subtle hover:text-ink"
            }`}
          >
            {/* The chosen icon turns a half circle in, once. */}
            <span key={active ? "on" : "off"} className={active ? "turn grid place-items-center" : "grid place-items-center"}>
              {o.icon}
            </span>
          </button>
        );
      })}
    </div>
  );
}
