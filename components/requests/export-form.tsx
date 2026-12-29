"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import DateInput from "@/components/shared/date-input";
import { getExportRangeError } from "@/lib/reports/export-range";

type Props = {
  /** Tham số cố định của lần xuất (loại đơn, trạng thái, nhân viên...). */
  params: Record<string, string>;
  fromDate: string;
  toDate: string;
};

const inputClass =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 mouse:min-h-9 sm:text-xs";
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold mouse:min-h-9";

/** Xuất danh sách đơn ra CSV/Excel. API bắt buộc có khoảng ngày nên luôn hiện sẵn hai ô ngày. */
export default function ExportForm({ params, fromDate, toDate }: Props) {
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      // Đổi bộ lọc của trang thì nạp lại hai ô ngày theo bộ lọc mới.
      key={`${fromDate}:${toDate}`}
      action="/api/reports/export"
      method="get"
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        const message = getExportRangeError(String(data.get("from") ?? ""), String(data.get("to") ?? ""));
        setError(message);
        if (message) event.preventDefault();
      }}
      className="space-y-2"
    >
      {Object.entries(params).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:justify-end">
        <label className="min-w-0 text-xs font-semibold text-slate-600 sm:w-44 mouse:w-36">
          Xuất từ ngày
          <DateInput name="from" defaultValue={fromDate} required className={inputClass} wrapperClassName="mt-1" />
        </label>
        <label className="min-w-0 text-xs font-semibold text-slate-600 sm:w-44 mouse:w-36">
          Đến ngày
          <DateInput name="to" defaultValue={toDate} required className={inputClass} wrapperClassName="mt-1" />
        </label>
        <button
          type="submit"
          name="format"
          value="csv"
          className={`${buttonClass} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
        >
          <Download className="h-4 w-4" />
          Xuất CSV
        </button>
        <button
          type="submit"
          name="format"
          value="xlsx"
          className={`${buttonClass} border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`}
        >
          <Download className="h-4 w-4" />
          Xuất Excel (.xlsx)
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs font-semibold text-red-700 sm:text-right">
          {error}
        </p>
      )}
    </form>
  );
}
