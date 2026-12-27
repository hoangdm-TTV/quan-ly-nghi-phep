"use client";

import { useRef } from "react";
import Form from "next/form";
import Link from "next/link";
import { Search } from "lucide-react";
import { useLiveSearch } from "@/components/shared/use-live-search";
import Button, { buttonClassName } from "@/components/ui/button";

const BASE_PATH = "/timesheet/company";
const fieldClass =
  "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 sm:min-h-10";

/** Bộ lọc bảng công công ty: ngừng gõ hoặc đổi lựa chọn là lọc ngay. */
export default function CompanyTimesheetFilters({
  q,
  section,
  unlinkedOnly,
  sections,
  pageSize,
  month,
  isDraft,
}: {
  q: string;
  section: string;
  unlinkedOnly: boolean;
  sections: Array<{ id: string; name: string }>;
  pageSize: number;
  month: string;
  isDraft: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const { search, setSearch, markSubmitted } = useLiveSearch(q, formRef);
  const submit = () => formRef.current?.requestSubmit();
  const resetQuery = new URLSearchParams({ month, ...(isDraft ? { draft: "1" } : {}), pageSize: String(pageSize) });

  return (
    <Form
      ref={formRef}
      action={BASE_PATH}
      scroll={false}
      prefetch={false}
      onSubmit={markSubmitted}
      className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]"
    >
      <input type="hidden" name="month" value={month} />
      {isDraft && <input type="hidden" name="draft" value="1" />}
      <input type="hidden" name="pageSize" value={pageSize} />
      <label className="text-xs font-semibold text-slate-700">
        Tìm nhân viên
        <input
          name="q"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
          placeholder="Tên, mã NV hoặc bộ phận"
          className={fieldClass}
        />
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Bộ phận
        <select key={section} name="section" defaultValue={section} onChange={submit} className={fieldClass}>
          <option value="">Tất cả bộ phận</option>
          {sections.map(({ id, name }) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Tài khoản
        <select
          key={String(unlinkedOnly)}
          name="account"
          defaultValue={unlinkedOnly ? "none" : ""}
          onChange={submit}
          className={fieldClass}
        >
          <option value="">Tất cả</option>
          <option value="none">Chưa gắn tài khoản</option>
        </select>
      </label>
      <div className="flex gap-2 self-end">
        <Button type="submit" icon={Search}>
          Tìm
        </Button>
        {(q || section || unlinkedOnly) && (
          <Link
            href={`${BASE_PATH}?${resetQuery}`}
            scroll={false}
            prefetch={false}
            className={buttonClassName({ variant: "secondary" })}
          >
            Xóa lọc
          </Link>
        )}
      </div>
    </Form>
  );
}
