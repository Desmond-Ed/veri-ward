export function WorkspaceSkeleton({ label }: { label: string }) {
  return (
    <div
      className="flex min-h-screen bg-slate-50 text-slate-900"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="hidden w-64 shrink-0 bg-[#0b1220] lg:block" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-14 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8" />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200" />
                <p className="text-xs font-medium text-slate-500">{label}</p>
              </div>
              <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-200" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-4"
                />
              ))}
            </div>

            <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
          </div>
        </main>
      </div>
    </div>
  );
}
