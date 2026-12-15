// "/feedback" shows the same form as "/", so any shared link works.
// e.g. /feedback?module=React pre-selects the React module (reminder links).
import FeedbackPage from "@/components/feedback/FeedbackPage";

export const metadata = { title: "Give feedback · Echo" };

export default async function FeedbackRoute({
  searchParams,
}: {
  searchParams: Promise<{ module?: string | string[] }>;
}) {
  const { module } = await searchParams;
  return <FeedbackPage presetModule={typeof module === "string" ? module.slice(0, 60) : undefined} />;
}
