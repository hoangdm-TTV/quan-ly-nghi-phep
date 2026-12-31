import type { ReactNode } from "react";
import Link from "next/link";
import EmptyState from "@/components/shared/empty-state";

export function formatMinutes(minutes: number) {
  if (minutes <= 0) return "0";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}'`;
  return rest ? `${hours}h${String(rest).padStart(2, "0")}` : `${hours}h`;
}

export function ReportCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">{title}</h2>
      {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export type SummaryTile = {
  label: string;
  value: string;
  hint?: string;
  tone?: "emerald" | "blue" | "amber" | "rose" | "slate";
};

const toneClass: Record<NonNullable<SummaryTile["tone"]>, string> = {
  emerald: "text-brand",
  blue: "text-blue-700",
  amber: "text-amber-700",
  rose: "text-rose-700",
  slate: "text-slate-900",
};

const tileAccentClass: Record<NonNullable<SummaryTile["tone"]>, string> = {
  emerald: "border-t-brand",
  blue: "border-t-blue-600",
  amber: "border-t-amber-500",
  rose: "border-t-rose-600",
  slate: "border-t-slate-400",
};

export function SummaryTiles({ tiles }: { tiles: SummaryTile[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <div
          key={tile.label}
          className={`min-w-0 rounded-2xl border border-slate-200/70 border-t-4 ${tileAccentClass[tile.tone ?? "slate"]} bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)]`}
        >
          <p className="text-xs font-semibold text-slate-500 sm:text-sm">{tile.label}</p>
          <p
            className={`mt-1 text-2xl font-black tabular-nums sm:text-3xl ${toneClass[tile.tone ?? "slate"]}`}
          >
            {tile.value}
          </p>
          {tile.hint && <p className="mt-1 text-xs text-slate-500">{tile.hint}</p>}
        </div>
      ))}
    </div>
  );
}

export function EmptyRow({ colSpan }: { colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan}>
        <EmptyState variant="inline" title="Chưa có dữ liệu trong kỳ." />
      </td>
    </tr>
  );
}

export const thClass =
  "whitespace-nowrap px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-500";
export const thNumClass =
  "whitespace-nowrap px-3 py-2.5 text-right text-xs font-bold uppercase tracking-wide text-slate-500";
export const tdClass = "px-3 py-2.5 text-sm text-slate-800";
export const tdNumClass = "px-3 py-2.5 text-right text-sm font-semibold tabular-nums text-slate-800";

/** Tên phòng ban trong bảng báo cáo: bấm để lọc theo phòng; nhóm chưa phân bổ chỉ là chữ. */
export function DepartmentLink({
  department,
  hrefFor,
}: {
  department: { departmentId: string | null; departmentName: string };
  hrefFor: (departmentId: string) => string;
}) {
  if (!department.departmentId) return <span className="font-semibold">{department.departmentName}</span>;
  return (
    <Link
      href={hrefFor(department.departmentId)}
      className="relative font-semibold text-emerald-800 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline mouse:after:hidden"
    >
      {department.departmentName}
    </Link>
  );
}
