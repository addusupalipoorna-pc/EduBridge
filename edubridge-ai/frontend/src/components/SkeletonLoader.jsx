export function SkeletonCard({ className = "h-28" }) {
  return (
    <div
      className={`rounded-3xl border border-slate-800/60 bg-slate-900/40 animate-pulse p-5 ${className}`}
      aria-hidden="true"
    >
      <div className="h-3 w-24 bg-slate-700/50 rounded-full mb-3" />
      <div className="h-6 w-36 bg-slate-700/40 rounded-lg mb-2" />
      <div className="h-2.5 w-48 bg-slate-700/30 rounded-full" />
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="max-w-6xl mx-auto space-y-6 w-full">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
      <SkeletonCard className="h-56" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SkeletonCard className="h-48" />
        <SkeletonCard className="h-48" />
      </div>
    </div>
  );
}
