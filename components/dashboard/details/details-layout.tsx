import type { ReactNode } from "react";
import Link from "next/link";
import PaginationControls from "@/components/shared/pagination-controls";
import type { pageOf } from "@/lib/pagination";

/** Khung trang /dashboard/details: tiêu đề, bộ lọc, khối danh sách và phân trang. */
export default function DetailsLayout({
  title,
  description,
  note,
  filters,
  pagination,
  children,
}: {
  title: string;
  description: string;
  /** Giải thích cách tính, hiện dưới tiêu đề. */
  note?: ReactNode;
  filters?: ReactNode;
  pagination: {
    params: Record<string, string | undefined>;
    controls: ReturnType<typeof pageOf>["controls"];
  };
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-6xl space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <Link href="/" className="inline-flex min-h-11 mouse:min-h-0 items-center text-xs font-semibold text-emerald-800 hover:underline">← Quay lại tổng quan</Link>
        <h1 className="mt-2 text-2xl font-black text-slate-900">{title}</h1>
        <p className="mt-1 text-sm text-slate-600">{description}</p>
        {note && <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-900">{note}</p>}
      </header>
      {filters}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {children}
        <PaginationControls basePath="/dashboard/details" params={pagination.params} {...pagination.controls} />
      </section>
    </main>
  );
}
