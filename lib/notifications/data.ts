// Server-side reads for the notification bell (add-on, groundwork).
// Uses the signed-in person's own session, so the database rules decide what they see:
// staff see notifications; each person sees and changes only their own read marks and settings.
import type { SupabaseClient } from "@supabase/supabase-js";
import { NOTIFICATION_KINDS, type NotificationKind, type TeamNotification } from "@/lib/notifications/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sb = SupabaseClient<any, any, any>;

/** Latest notifications for this person, filtered by their settings, with read flags. */
export async function listNotifications(sb: Sb, userId: string, limit = 30): Promise<{ items: TeamNotification[]; unread: number }> {
  const kinds = await getKinds(sb, userId);
  const [list, reads] = await Promise.all([
    sb
      .from("notifications")
      .select("notification_id,kind,severity,title,detail,link,batch_module_id,created_at")
      .in("kind", kinds)
      .order("created_at", { ascending: false })
      .limit(limit),
    sb.from("notification_reads").select("notification_id").eq("user_id", userId),
  ]);
  if (list.error) throw new Error(list.error.message);
  if (reads.error) throw new Error(reads.error.message);
  const readIds = new Set(((reads.data ?? []) as { notification_id: number }[]).map((r) => r.notification_id));
  const items = ((list.data ?? []) as Omit<TeamNotification, "read">[]).map((n) => ({ ...n, read: readIds.has(n.notification_id) }));
  return { items, unread: items.filter((n) => !n.read).length };
}

/** Which kinds this person wants (all, when they have never changed it). */
export async function getKinds(sb: Sb, userId: string): Promise<NotificationKind[]> {
  const { data, error } = await sb.from("notification_settings").select("kinds").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  const kinds = ((data as { kinds: string[] } | null)?.kinds ?? [...NOTIFICATION_KINDS]).filter((k): k is NotificationKind =>
    (NOTIFICATION_KINDS as readonly string[]).includes(k),
  );
  return kinds;
}

export async function markRead(sb: Sb, userId: string, ids: number[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await sb
    .from("notification_reads")
    .upsert(ids.map((notification_id) => ({ user_id: userId, notification_id })), { onConflict: "user_id,notification_id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
}

export async function saveKinds(sb: Sb, userId: string, kinds: NotificationKind[]): Promise<void> {
  const clean = kinds.filter((k) => (NOTIFICATION_KINDS as readonly string[]).includes(k));
  const { error } = await sb
    .from("notification_settings")
    .upsert({ user_id: userId, kinds: clean, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
}
