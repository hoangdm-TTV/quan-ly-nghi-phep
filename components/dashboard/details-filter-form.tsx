"use client";

import { useRef, useState } from "react";
import DateInput from "@/components/shared/date-input";

const controlClassName =
  "min-h-10 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm";
const labelClassName = "mb-1.5 block text-xs font-bold text-slate-700";

function normalizeSearch(value: string) {
  return value
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .trim();
}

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

export default function DetailsFilterForm({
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
  const [employeeSearch, setEmployeeSearch] = useState(
    () => users.find((item) => item.id === employeeId)?.full_name ?? "",
  );
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);

  const submitAfterChange = () => {
    window.setTimeout(() => formRef.current?.requestSubmit(), 0);
  };

  const normalizedSearch = normalizeSearch(employeeSearch);
  const matchingUsers =
    suggestionsOpen && normalizedSearch
      ? users
          .filter((item) =>
            normalizeSearch(item.full_name).includes(normalizedSearch),
          )
          .slice(0, 50)
      : [];

  const clearHref = `/dashboard/details?${new URLSearchParams(hiddenParams).toString()}`;
  const hasFilters = Boolean(
    fromDate || toDate || departmentId || employeeId || sort === "delay",
  );

  return (
    <form
      ref={formRef}
      method="get"
      action="/dashboard/details"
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
                setEmployeeSearch("");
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
          <div className="relative min-w-0">
            <label htmlFor="details-employee" className={labelClassName}>
              Nhân viên
            </label>
            <input type="hidden" name="employeeId" value={employee} />
            <input
              id="details-employee"
              type="search"
              value={employeeSearch}
              onChange={(event) => {
                const value = event.target.value;
                setEmployeeSearch(value);
                setSuggestionsOpen(true);
                // Xoá trắng ô thì quay về "Tất cả nhân viên".
                if (!value.trim() && employee) {
                  setEmployee("");
                  submitAfterChange();
                }
              }}
              onFocus={() => setSuggestionsOpen(true)}
              onBlur={() => window.setTimeout(() => setSuggestionsOpen(false), 150)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
                if (event.key === "Escape") setSuggestionsOpen(false);
              }}
              autoComplete="off"
              role="combobox"
              aria-expanded={matchingUsers.length > 0}
              aria-controls="details-employee-options"
              aria-autocomplete="list"
              placeholder="Gõ tên nhân viên..."
              className={controlClassName}
            />
            {suggestionsOpen && normalizedSearch && !(employee && users.find((item) => item.id === employee)?.full_name === employeeSearch) && (
              <div
                id="details-employee-options"
                role="listbox"
                className="absolute left-0 right-0 z-20 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg"
              >
                {matchingUsers.length > 0 ? (
                  matchingUsers.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={item.id === employee}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setEmployee(item.id);
                        setEmployeeSearch(item.full_name);
                        setSuggestionsOpen(false);
                        submitAfterChange();
                      }}
                      className="block w-full border-b border-slate-100 px-3 py-2 text-left text-sm text-slate-800 last:border-0 hover:bg-emerald-50"
                    >
                      {item.full_name}
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-2 text-sm text-slate-500">
                    Không tìm thấy nhân viên phù hợp.
                  </p>
                )}
              </div>
            )}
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
          <a
            href={clearHref}
            className="flex h-10 w-full items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:text-sm lg:w-auto"
          >
            Xóa lọc
          </a>
        </div>
      )}
    </form>
  );
}
