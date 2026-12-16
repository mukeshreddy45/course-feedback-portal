"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

// "Action taken" + note for one batch-module on the Needs Attention page.
// Saved in action_items in the signed-in employee's name; every change is also
// written to action_item_history by the database.
export default function ActionPanel({
  batchModuleId,
  status,
  note,
  takenAt,
  updatedBy,
  updatedAt,
}: {
  batchModuleId: number;
  status: string | null;
  note: string | null;
  takenAt: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
}) {
  const router = useRouter();
  const taken = status === "action_taken";
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  // Hide the "Saved" message after a few seconds.
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(null), 4000);
    return () => clearTimeout(t);
  }, [saved]);

  async function save(nextStatus: "action_taken" | "open") {
    setBusy(true);
    setError(null);
    const sb = supabaseBrowser();
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) {
      setError("Your session expired. Please sign in again.");
      setBusy(false);
      return;
    }
    const now = new Date().toISOString();
    const { error: dbError } = await sb.from("action_items").upsert(
      {
        batch_module_id: batchModuleId,
        status: nextStatus,
        note: text.trim() || null,
        action_taken_at: nextStatus === "action_taken" ? (taken && takenAt ? takenAt : now) : null,
        updated_by: user.id,
        updated_at: now,
      },
      { onConflict: "batch_module_id" },
    );
    setBusy(false);
    if (dbError) {
      console.error("Action save failed:", dbError.message);
      setError("Could not save right now. Your note is still here; please try again.");
      return;
    }
    setEditing(false);
    setSaved(nextStatus === "action_taken" ? "Saved. Action taken is recorded." : "Reopened. It is back on the open list.");
    router.refresh();
  }

  if (taken && !editing) {
    return (
      <div className="rounded-2xl border border-ok/30 bg-ok/8 p-3">
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ok">
          ✓ Action taken
          <span className="text-xs font-normal text-subtle">
            {updatedBy ?? "Team"} ·{" "}
            {updatedAt
              ? new Date(updatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })
              : ""}
          </span>
        </p>
        {note && <p className="mt-1.5 whitespace-pre-wrap text-sm">{note}</p>}
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => setEditing(true)} className="rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:text-ink">
            Edit note
          </button>
          <button type="button" disabled={busy} onClick={() => save("open")} className="rounded-full px-3 py-1.5 text-xs text-muted hover:text-ink">
            Reopen
          </button>
        </div>
        {error && <p className="mt-2 text-xs text-danger">{error}</p>}
        {saved && <p key={saved} role="status" className="rise mt-2 text-xs font-medium text-ok"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="-mt-px mr-1 inline-block align-middle" aria-hidden="true"><path className="draw" d="M5 12l5 5L20 7" /></svg>{saved}</p>}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface-2/60 p-3">
      <label className="block">
        <span className="micro">What was done? (optional note)</span>
        <textarea
          rows={2}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Spoke to the trainer; extra practice session booked for Friday"
          className="mt-1 w-full resize-y rounded-xl border border-line bg-surface-solid px-3 py-2 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand-dim"
        />
      </label>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      {saved && <p key={saved} role="status" className="rise mt-1 text-xs font-medium text-ok"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="-mt-px mr-1 inline-block align-middle" aria-hidden="true"><path className="draw" d="M5 12l5 5L20 7" /></svg>{saved}</p>}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => save("action_taken")}
          className="press inline-flex h-9 items-center rounded-full bg-cta px-4 text-sm font-semibold text-cta-ink hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Saving…" : taken ? "Save note" : "Mark action taken"}
        </button>
        {editing && (
          <button type="button" onClick={() => setEditing(false)} className="h-9 rounded-full px-3 text-sm text-muted hover:text-ink">
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
