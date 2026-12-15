"use client";

import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/browser";

export default function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await supabaseBrowser().auth.signOut();
        router.replace("/login");
        router.refresh();
      }}
      className="rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:border-line-strong hover:text-ink"
    >
      Sign out
    </button>
  );
}
