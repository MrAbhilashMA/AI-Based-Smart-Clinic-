export function CardSkeleton({ count = 3, className = '' }: { count?: number; className?: string }) {
  return (
    <div className={`grid gap-4 ${className || 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`} aria-busy="true" aria-label="Loading content">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full skeleton-pulse shrink-0" />
            <div className="space-y-2 flex-1">
              <div className="h-3.5 w-2/3 rounded skeleton-pulse" />
              <div className="h-3 w-1/2 rounded skeleton-pulse" />
            </div>
          </div>
          <div className="space-y-2 pt-2">
            <div className="h-3 w-full rounded skeleton-pulse" />
            <div className="h-3 w-5/6 rounded skeleton-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden" aria-busy="true" aria-label="Loading table">
      <div className="p-5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
        <div className="h-4 w-44 rounded skeleton-pulse" />
        <div className="h-8 w-56 rounded-lg skeleton-pulse" />
      </div>
      <div className="divide-y divide-[#E2E8F0]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
            <div className="h-3.5 w-16 rounded skeleton-pulse" />
            <div className="h-3.5 w-32 rounded skeleton-pulse" />
            <div className="h-3.5 w-24 rounded skeleton-pulse hidden sm:block" />
            <div className="h-6 w-24 rounded-md skeleton-pulse" />
            <div className="h-7 w-20 rounded-md skeleton-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function KpiSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className={`grid gap-4 ${
        count >= 6
          ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6'
          : 'grid-cols-2 lg:grid-cols-4'
      }`}
      aria-busy="true"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-2.5">
          <div className="h-3 w-20 rounded skeleton-pulse" />
          <div className="h-7 w-14 rounded skeleton-pulse" />
        </div>
      ))}
    </div>
  );
}
