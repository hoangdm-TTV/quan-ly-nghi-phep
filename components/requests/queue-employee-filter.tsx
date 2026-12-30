"use client";

import { useRef, useState } from "react";
import Form from "next/form";
import Link from "next/link";
import EmployeeCombobox from "@/components/shared/employee-combobox";
import MobileCollapse from "@/components/shared/mobile-collapse";
import remountOnUrlChange from "@/components/shared/remount-on-url-change";

const controlClassName =
  "min-h-11 w-full mouse:min-h-10 min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand sm:text-sm";

/** Bộ lọc theo tên cho các hàng đợi duyệt/xác nhận (tự lọc khi chọn). */
function QueueEmployeeFilter({
  action,
  employeeId = "",
  pageSize,
  users,
}: {
  action: string;
  employeeId?: string;
  /** Số dòng mỗi trang đang chọn, giữ nguyên khi lọc. */
  pageSize?: string;
  users: Array<{ id: string; full_name: string }>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [selected, setSelected] = useState(employeeId);
  // Hàng đợi chỉ có đơn của một người: trên điện thoại ẩn bộ lọc để đơn lên cao hơn.
  const hideOnMobile = !employeeId && users.length < 2;

  return (
    <div className={hideOnMobile ? "hidden sm:block" : undefined}>
    <MobileCollapse label="Lọc theo nhân viên" defaultOpen={Boolean(employeeId)}>
    <Form
      ref={formRef}
      action={action}
      scroll={false}
      prefetch={false}
      className="flex flex-col gap-2 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-end sm:gap-3"
    >
      {pageSize && <input type="hidden" name="pageSize" value={pageSize} />}
      <div className="min-w-0 flex-1 sm:max-w-sm">
        <label
          htmlFor={`${action}-employee`}
          className="mb-1.5 block text-xs font-bold text-slate-700"
        >
          Lọc theo nhân viên
        </label>
        <EmployeeCombobox
          id={`${action}-employee`}
          users={users}
          value={selected}
          onChange={(next) => {
            setSelected(next);
            window.setTimeout(() => formRef.current?.requestSubmit(), 0);
          }}
          className={controlClassName}
        />
      </div>
      {employeeId && (
        <Link
          href={pageSize ? `${action}?pageSize=${encodeURIComponent(pageSize)}` : action}
          scroll={false}
          prefetch={false}
          className="flex h-11 items-center mouse:h-10 justify-center rounded-xl border border-slate-300 bg-slate-50 px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:text-sm"
        >
          Xóa lọc
        </Link>
      )}
    </Form>
    </MobileCollapse>
    </div>
  );
}

export default remountOnUrlChange(QueueEmployeeFilter, (props) => [
  props.employeeId,
]);
