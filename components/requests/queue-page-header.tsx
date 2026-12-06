import type { ReactNode } from "react";
import Link from "next/link";

export function ApprovalQueueHeader({
  title,
  badge,
  description,
  switchLink,
}: {
  title: ReactNode;
  badge: ReactNode;
  description: ReactNode;
  switchLink: { href: string; label: string };
}) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {title}
          </h1>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
            {badge}
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">{description}</p>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href={switchLink.href}
          className="px-4 py-2 text-xs sm:text-sm font-bold rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
        >
          {switchLink.label}
        </Link>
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
    <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
          {badge}
        </span>
      </div>
    </header>
  );
}
