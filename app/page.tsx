// "/" opens straight on the learner feedback form (option A).
// Team members use /login (Stage 6), which is not linked from here.
import FeedbackPage from "@/components/feedback/FeedbackPage";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string | string[] }>;
}) {
  const { module } = await searchParams;
  return <FeedbackPage presetModule={typeof module === "string" ? module.slice(0, 60) : undefined} />;
}
