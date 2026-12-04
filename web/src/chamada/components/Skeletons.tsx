export function ClassCardsSkeleton({ count = 6 }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white rounded-2xl border border-slate-200 p-5 animate-pulse"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2.5 flex-1">
              <div className="h-5 w-36 bg-slate-200 rounded-lg" />
              <div className="h-4 w-24 bg-slate-100 rounded-md" />
            </div>
            <div className="h-10 w-10 bg-slate-100 rounded-xl" />
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <div className="h-3.5 w-28 bg-slate-100 rounded" />
            <div className="h-4 w-4 bg-slate-200 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StudentListSkeleton({ count = 8 }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center justify-between gap-3 animate-pulse"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-8 h-8 rounded-full bg-slate-200 shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-4 w-44 max-w-full bg-slate-200 rounded" />
              <div className="h-3 w-20 bg-slate-100 rounded" />
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="w-12 h-11 rounded-xl bg-slate-100" />
            <div className="w-12 h-11 rounded-xl bg-slate-100" />
            <div className="w-12 h-11 rounded-xl bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
