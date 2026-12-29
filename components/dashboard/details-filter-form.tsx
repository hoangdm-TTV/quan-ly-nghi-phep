"use client";

import { useRef, useState } from "react";
import Form from "next/form";
import Link from "next/link";
import DateInput from "@/components/shared/date-input";
import EmployeeCombobox from "@/components/shared/employee-combobox";
import remountOnUrlChange from "@/components/shared/remount-on-url-change";

const controlClassName =
  "min-h-11 mouse:min-h-10 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand sm:text-sm";
const labelClassName = "mb-1.5 block text-xs font-bold text-slate-700";

type Props = {
  /** Các tham số giữ nguyên khi lọc (type, status, scope, late...). */
  hiddenParams: Record<string, string>;
  fromDate?: string;
  toDate?: string;
  departmentId?: string;
  employeeId?: string;
  sort?: string;
  showEmployeeFilters: boolean;
  showSort: boolean;
  departments: Array<{ id: string; name: string }>;
  users: Array<{ id: string; full_name: string }>;
};

function DetailsFilterForm({
  hiddenParams,
  fromDate = "",
  toDate = "",
  departmentId = "",
  employeeId = "",
  sort = "latest",
  showEmployeeFilters,
  showSort,
  departments,
  users,
}: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [from, setFrom] = useState(fromDate);
  const [to, setTo] = useState(toDate);
  const [department, setDepartment] = useState(departmentId);
  const [employee, setEmployee] = useState(employeeId);
  const submitAfterChange = () => {
    window.setTimeout(() => formRef.current?.requestSubmit(), 0);
  };

  const clearHref = `/dashboard/details?${new URLSearchParams(hiddenParams).toString()}`;
  const hasFilters = Boolean(
    fromDate || toDate || departmentId || employeeId || sort === "delay",
  );

  return (
    <Form
      ref={formRef}
      action="/dashboard/details"
      scroll={false}
      prefetch={false}
      className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 sm:p-5 lg:grid-cols-3 xl:grid-cols-6"
    >
      {Object.entries(hiddenParams).map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <div className="min-w-0">
        <label htmlFor="details-from" className={labelClassName}>
          Từ ngày
        </label>
        <DateInput
          id="details-from"
          name="from"
          value={from}
          onChange={(value) => {
            setFrom(value);
            submitAfterChange();
          }}
          className={controlClassName}
        />
      </div>
      <div className="min-w-0">
        <label htmlFor="details-to" className={labelClassName}>
          Đến ngày
        </label>
        <DateInput
          id="details-to"
          name="to"
          value={to}
          onChange={(value) => {
            setTo(value);
            submitAfterChange();
          }}
          className={controlClassName}
        />
      </div>
      {showEmployeeFilters && (
        <>
          <div className="min-w-0">
            <label htmlFor="details-department" className={labelClassName}>
              Phòng ban
            </label>
            <select
              id="details-department"
              name="departmentId"
              value={department}
              onChange={(event) => {
                setDepartment(event.target.value);
                setEmployee("");
                submitAfterChange();
              }}
              className={controlClassName}
            >
              <option value="">Tất cả phòng ban</option>
              <option value="none">Chưa phân bổ</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="details-employee" className={labelClassName}>
              Nhân viên
            </label>
            <EmployeeCombobox
              id="details-employee"
              users={users}
              value={employee}
              onChange={(next) => {
                setEmployee(next);
                submitAfterChange();
              }}
              className={controlClassName}
            />
          </div>
        </>
      )}
      {showSort && (
        <div className="min-w-0">
          <label htmlFor="details-sort" className={labelClassName}>
            Sắp xếp
          </label>
          <select
            id="details-sort"
            name="sort"
            defaultValue={sort}
            onChange={submitAfterChange}
            className={controlClassName}
          >
            <option value="latest">Mới nhất</option>
            <option value="delay">Trễ nhiều nhất</option>
          </select>
        </div>
      )}
      {hasFilters && (
        <div className="flex items-end">
          <Link
            href={clearHref}
            scroll={false}
            prefetch={false}
            className="flex h-11 mouse:h-10 w-full items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:text-sm lg:w-auto"
          >
            Xóa lọc
          </Link>
        </div>
      )}
    </Form>
  );
}

export default remountOnUrlChange(DetailsFilterForm, (props) => [
  props.fromDate,
  props.toDate,
  props.departmentId,
  props.employeeId,
  props.sort,
]);
