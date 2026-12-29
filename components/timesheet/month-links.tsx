"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { monthLabel } from "@/lib/timesheet/month";

/** Hàng nút chọn tháng, cuộn ngang trên điện thoại. */
export default function MonthLinks({
  months,
  selected,
  hrefs,
}: {
  months: string[];
  selected: string;
  /** Link của từng tháng, cùng thứ tự với `months`. */
  hrefs: string[];
}) {
  const navRef = useRef<HTMLElement>(null);
  // Tháng cũ nằm khuất bên phải trên điện thoại: đưa tháng đang chọn vào giữa.
  useEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector<HTMLElement>("[aria-current=page]");
    if (nav && current) nav.scrollLeft = current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2;
  }, [selected]);
  return (
    <nav ref={navRef} aria-label="Chọn tháng" className="relative flex gap-2 overflow-x-auto pb-1">
      {months.map((month, index) => (
        <Link
          key={month}
          href={hrefs[index]}
          prefetch={false}
          aria-current={month === selected ? "page" : undefined}
          className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl border px-4 text-sm font-semibold mouse:min-h-10 ${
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
