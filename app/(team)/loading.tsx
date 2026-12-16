// Shown instantly while a team page loads its numbers from the database:
// a thin molten glint runs along the top, and frosted skeletons shimmer slowly.
export default function TeamLoading() {
  return (
    <div className="flex flex-col gap-5" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <div className="relative h-0.5 w-full overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="glint-bar absolute inset-y-0 w-1/3 rounded-full bg-gradient-to-r from-transparent via-brand to-transparent" />
      </div>
      <div className="sheen h-10 w-64 rounded-xl bg-surface-2" />
      <div className="sheen h-12 w-full rounded-2xl bg-surface-2" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="sheen h-24 rounded-[20px] border border-line bg-surface" />
        ))}
      </div>
      <div className="sheen h-72 rounded-[20px] border border-line bg-surface" />
      <p className="micro text-center">Loading the latest feedback…</p>
    </div>
  );
}
