export default function DoctorCardSkeleton() {
  return (
    <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-sm animate-pulse">
      <div className="flex items-start gap-4">
        <div className="h-16 w-16 rounded-2xl bg-slate-200 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-5 w-24 rounded-full bg-blue-100/80" />
          <div className="h-5 w-40 rounded-lg bg-slate-200" />
          <div className="h-3.5 w-28 rounded-lg bg-slate-100" />
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <div className="h-3.5 w-full rounded bg-slate-100" />
        <div className="h-3.5 w-4/5 rounded bg-slate-100" />
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3">
        <div className="space-y-1.5">
          <div className="h-3 w-14 rounded bg-slate-200" />
          <div className="h-4 w-10 rounded bg-slate-200" />
        </div>
        <div className="space-y-1.5">
          <div className="h-3 w-10 rounded bg-slate-200" />
          <div className="h-4 w-12 rounded bg-slate-200" />
        </div>
        <div className="space-y-1.5">
          <div className="h-3 w-14 rounded bg-slate-200" />
          <div className="h-4 w-12 rounded bg-slate-200" />
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 flex gap-3">
        <div className="h-10 flex-1 rounded-xl bg-slate-100" />
        <div className="h-10 flex-1 rounded-xl bg-blue-100" />
      </div>
    </div>
  );
}
