// Shared types and labels for team notifications (add-on, groundwork).
// The database creates notifications (010_notifications.sql); the website only reads
// them and records what each person has read. Notifications never hold learner data.

export const NOTIFICATION_KINDS = ["rating_drop", "low_response", "action_followup", "recurring_theme", "data_check"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
export type NotificationSeverity = "critical" | "attention" | "info";

export type TeamNotification = {
  notification_id: number;
  kind: NotificationKind;
  severity: NotificationSeverity;
  title: string;
  detail: string | null;
  link: string; // always a staff page: /dashboard…, /data…, /status
  batch_module_id: number | null;
  created_at: string;
  read: boolean;
};

export const KIND_INFO: Record<NotificationKind, { label: string; description: string }> = {
  rating_drop: { label: "Rating drops", description: "A batch-module falls into Needs attention or Critical" },
  low_response: { label: "Low response", description: "Weekly, for batch-modules under 50% response" },
  action_followup: { label: "Action follow-ups", description: "7 days after Action Taken: before vs since" },
  recurring_theme: { label: "Recurring themes", description: "The same improvement theme 3+ times in a week" },
  data_check: { label: "Data checks", description: "An import or LMS sync rejected rows" },
};

export const SEVERITY_INFO: Record<NotificationSeverity, { label: string; tone: "danger" | "orange" | "info" }> = {
  critical: { label: "Critical", tone: "danger" },
  attention: { label: "Attention", tone: "orange" },
  info: { label: "Info", tone: "info" },
};

/** Only follow links to our own staff pages (defence in depth; the database checks this too). */
export function safeLink(link: string): string {
  return /^\/(dashboard|data|status)(\/|\?|$)/.test(link) ? link : "/dashboard";
}

/** "2 min ago", "3 h ago", "12 Dec" in IST. */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
}
