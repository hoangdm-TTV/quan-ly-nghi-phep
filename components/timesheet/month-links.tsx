import Link from "next/link";
import { monthLabel } from "@/lib/timesheet/month";

/** Hàng nút chọn tháng, cuộn ngang trên điện thoại. */
export default function MonthLinks({
  months,
  selected,
  hrefFor,
}: {
  months: string[];
  selected: string;
  hrefFor: (month: string) => string;
}) {
  return (
    <nav aria-label="Chọn tháng" className="flex gap-2 overflow-x-auto pb-1">
      {months.map((month) => (
        <Link
          key={month}
          href={hrefFor(month)}
          prefetch={false}
          aria-current={month === selected ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border px-4 text-sm font-semibold sm:min-h-10 ${
            month === selected
              ? "border-brand bg-brand text-white"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          {monthLabel(month)}
        </Link>
      ))}
    </nav>
  );
}
