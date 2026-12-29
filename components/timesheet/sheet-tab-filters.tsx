"use client";

import { useRef } from "react";
import Form from "next/form";
import { Search } from "lucide-react";
import { useLiveSearch } from "@/components/shared/use-live-search";
import Button from "@/components/ui/button";

const fieldClass =
  "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 mouse:min-h-10";

/** Chọn sheet và tìm trong sheet: ngừng gõ hoặc đổi sheet là lọc ngay. */
export default function SheetTabFilters({
  tab,
  tabs,
  q,
  pageSize,
}: {
  tab: string;
  tabs: Array<{ name: string; hidden: boolean }>;
  q: string;
  pageSize: number;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const { search, setSearch, markSubmitted } = useLiveSearch(q, formRef);
  return (
    <Form
      ref={formRef}
      action="/timesheet/sheets"
      scroll={false}
      prefetch={false}
      onSubmit={markSubmitted}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_auto]"
    >
      <input type="hidden" name="pageSize" value={pageSize} />
      <label className="col-span-2 min-w-0 text-xs font-semibold text-slate-700 sm:col-span-1">
        Sheet
        <select
          key={tab}
          name="tab"
          defaultValue={tab}
          onChange={() => formRef.current?.requestSubmit()}
          className={fieldClass}
        >
          {tabs.map(({ name, hidden }) => (
            <option key={name} value={name}>{hidden ? `${name} (đang ẩn)` : name}</option>
          ))}
        </select>
      </label>
      <label className="min-w-0 text-xs font-semibold text-slate-700">
        Tìm trong sheet
        <input
          name="q"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
          placeholder="Tên, mã NV hoặc ngày"
          className={fieldClass}
        />
      </label>
      <Button type="submit" icon={Search} className="self-end">
        Tìm
      </Button>
    </Form>
  );
}
