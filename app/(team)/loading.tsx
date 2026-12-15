// Shown instantly while a team page loads its numbers from the database.
export default function TeamLoading() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className="h-10 w-64 animate-pulse rounded-xl bg-surface-2" />
      <div className="h-12 w-full animate-pulse rounded-2xl bg-surface-2" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-[20px] border border-line bg-surface" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-[20px] border border-line bg-surface" />
      <p className="micro text-center">Loading the latest feedback…</p>
    </div>
  );
}
