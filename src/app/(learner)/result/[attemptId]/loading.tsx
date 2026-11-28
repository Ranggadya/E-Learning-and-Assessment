export default function ResultLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat hasil pengerjaan">
      <div className="h-4 w-56 animate-pulse rounded-md bg-subtle" />

      {/* Skeleton Hero Scorecard */}
      <div className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center">
          <div className="space-y-3">
            <div className="h-5 w-36 animate-pulse rounded-md bg-subtle" />
            <div className="h-8 w-72 animate-pulse rounded-lg bg-subtle" />
            <div className="h-4 w-48 animate-pulse rounded-md bg-subtle" />
            <div className="flex gap-2.5 pt-2">
              <div className="h-10 w-32 animate-pulse rounded-xl bg-subtle" />
              <div className="h-10 w-32 animate-pulse rounded-xl bg-subtle" />
            </div>
          </div>
          <div className="h-40 w-full animate-pulse rounded-2xl bg-subtle" />
        </div>
      </div>

      {/* Skeleton 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
        <div className="h-80 w-full animate-pulse rounded-2xl border border-line bg-surface p-5" />
        <div className="h-96 w-full animate-pulse rounded-2xl border border-line bg-surface p-6" />
      </div>
    </div>
  );
}
