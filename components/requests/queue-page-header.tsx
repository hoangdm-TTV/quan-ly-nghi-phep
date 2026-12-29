import type { ReactNode } from "react";

export function ApprovalQueueHeader({
  title,
  badge,
  description,
}: {
  title: ReactNode;
  badge: ReactNode;
  description: ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-slate-200/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
      <div>
        <div className="flex items-center justify-between gap-2 sm:justify-start">
          <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
            {title}
          </h1>
          <span className="shrink-0 whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
            {badge}
          </span>
        </div>
        <p className="mt-1 hidden text-sm text-slate-500 sm:block">{description}</p>
      </div>
    </div>
  );
}

export function ConfirmationQueueHeader({
  title,
  description,
  badge,
}: {
  title: ReactNode;
  description: ReactNode;
  badge: ReactNode;
}) {
  return (
    <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-black text-slate-900 sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 hidden text-sm text-slate-500 sm:block">{description}</p>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
          {badge}
        </span>
      </div>
    </header>
  );
}
