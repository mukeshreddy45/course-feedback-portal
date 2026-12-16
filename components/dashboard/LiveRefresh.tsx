"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

// Listens for new feedback (Supabase Realtime) and refreshes whichever team page is open
// (all six dashboards, /data, /status) about 2 seconds after new feedback arrives, without anyone clicking refresh.
// Rendered once in the team layout, so there is a single connection.
export default function LiveRefresh() {
  const router = useRouter();
  const [status, setStatus] = useState<"connecting" | "live" | "offline">("connecting");
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  // Several submissions within 2 seconds lead to ONE refresh, not one per submission.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const sb = supabaseBrowser();
    const channel = sb
      .channel("team-feedback")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "feedback_responses" }, () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          setLastUpdate(new Date());
          router.refresh();
        }, 2000);
      })
      .subscribe((s: string) => {
        if (s === "SUBSCRIBED") setStatus("live");
        else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") setStatus("offline");
      });
    return () => {
      if (timer.current) clearTimeout(timer.current);
      sb.removeChannel(channel);
    };
  }, [router]);

  const label =
    status === "live"
      ? lastUpdate
        ? `Live · updated ${lastUpdate.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
        : "Live"
      : status === "connecting"
        ? "Connecting…"
        : "Live updates paused · refresh to update";

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] ${
        status === "live" ? "border-ok/40 bg-surface-solid/60 text-ok" : "border-line text-subtle"
      }`}
      aria-live="polite"
    >
      {/* The dot ripples once each time new feedback refreshes the page. */}
      <span
        key={lastUpdate?.getTime() ?? 0}
        className={`h-2 w-2 rounded-full ${status === "live" ? `bg-ok ${lastUpdate ? "ripple" : ""}` : "bg-subtle"}`}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
