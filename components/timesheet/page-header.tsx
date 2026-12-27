import type { ReactNode } from "react";

export default function TimesheetPageHeader({ title, description }: { title: string; description: ReactNode }) {
  return (
    <header>
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">{description}</p>
    </header>
  );
}
