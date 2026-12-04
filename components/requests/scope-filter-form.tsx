"use client";

import { useRef, useState } from "react";
import {
  dashboardDateViewOptions,
  isDashboardDateView,
  type DashboardDateFilterSelection,
} from "@/lib/dashboard/report-filter-options";
import DateFilterInput from "@/components/date-filter-input";

type Option = { id: string; name: string };
type UserOption = { id: string; full_name: string; role: string };

type Props = {
  basePath: "/leave" | "/out-office";
  status?: string;
  departmentId?: string;
  teamId?: string;
  employeeId?: string;
  dateFilter: DashboardDateFilterSelection;
  departments: Option[];
  teams: Array<Option & { department_id: string | null }>;
  users: UserOption[];
};

export default function ScopeFilterForm({
  basePath,
  status,
  departmentId = "",
  teamId = "",
  employeeId = "",
  dateFilter,
  departments,
  teams,
  users,
}: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [selectedDepartment, setSelectedDepartment] = useState(departmentId);
  const [selectedTeam, setSelectedTeam] = useState(teamId);
  const [selectedEmployee, setSelectedEmployee] = useState(employeeId);
  const [selectedView, setSelectedView] = useState(dateFilter.view);
  const [dayDate, setDayDate] = useState(dateFilter.dayDate);
  const [weekDate, setWeekDate] = useState(dateFilter.weekDate);
  const [rangeFrom, setRangeFrom] = useState(dateFilter.fromDate);
  const [rangeTo, setRangeTo] = useState(dateFilter.toDate);

  const submitAfterChange = () => {
    window.setTimeout(() => formRef.current?.requestSubmit(), 0);
  };

  const clearFilters = () => {
    const params = new URLSearchParams({ tab: "scope" });
    if (status && status !== "ALL") params.set("status", status);
    window.location.assign(`${basePath}?${params.toString()}`);
  };

  const hasFilters = Boolean(
    selectedDepartment ||
      selectedTeam ||
      selectedEmployee ||
      dateFilter.view !== "all",
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-800">Bộ lọc danh sách</p>
          <p className="text-xs text-slate-500">
            Chọn điều kiện, hệ thống sẽ tự động cập nhật kết quả.
          </p>
        </div>
        {hasFilters && (
          <span className="text-xs font-semibold text-[#005a3c]">
            Đang áp dụng bộ lọc
          </span>
        )}
      </div>
      <form
        ref={formRef}
        method="get"
        className="grid grid-cols-1 gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:grid-cols-2 sm:p-5 lg:grid-cols-3 xl:grid-cols-7"
      >
        <input type="hidden" name="tab" value="scope" />
        {status && status !== "ALL" && (
          <input type="hidden" name="status" value={status} />
        )}

        <div className="min-w-0">
          <label
            htmlFor={`${basePath}-view`}
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Kiểu xem
          </label>
          <select
            id={`${basePath}-view`}
            name="view"
            value={selectedView}
            onChange={(event) => {
              if (isDashboardDateView(event.target.value)) {
                setSelectedView(event.target.value);
                submitAfterChange();
              }
            }}
            className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
          >
            {dashboardDateViewOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {selectedView === "day" && (
          <div className="min-w-0">
            <label
              htmlFor={`${basePath}-day-date`}
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Ngày
            </label>
            <DateFilterInput
              id={`${basePath}-day-date`}
              name="dayDate"
              value={dayDate}
              onChange={(value) => {
                setDayDate(value);
                submitAfterChange();
              }}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
            />
          </div>
        )}

        {selectedView === "week" && (
          <div className="min-w-0">
            <label
              htmlFor={`${basePath}-week-date`}
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Ngày trong tuần
            </label>
            <DateFilterInput
              id={`${basePath}-week-date`}
              name="weekDate"
              value={weekDate}
              onChange={(value) => {
                setWeekDate(value);
                submitAfterChange();
              }}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
            />
          </div>
        )}

        {selectedView === "month" && (
          <div className="min-w-0">
            <label
              htmlFor={`${basePath}-month`}
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Tháng
            </label>
            <input
              id={`${basePath}-month`}
              name="month"
              type="month"
              min="1900-01"
              max="9999-12"
              defaultValue={dateFilter.month}
              onChange={submitAfterChange}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
            />
          </div>
        )}

        {selectedView === "year" && (
          <div className="min-w-0">
            <label
              htmlFor={`${basePath}-year`}
              className="mb-1.5 block text-xs font-bold text-slate-700"
            >
              Năm
            </label>
            <input
              id={`${basePath}-year`}
              name="year"
              type="number"
              min="1900"
              max="9999"
              step="1"
              defaultValue={dateFilter.year}
              onChange={submitAfterChange}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
            />
          </div>
        )}

        <div className="min-w-0">
          <label
            htmlFor={`${basePath}-department`}
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Phòng ban
          </label>
          <select
            id={`${basePath}-department`}
            name="departmentId"
            value={selectedDepartment}
            onChange={(event) => {
              setSelectedDepartment(event.target.value);
              setSelectedTeam("");
              setSelectedEmployee("");
              submitAfterChange();
            }}
            className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
          >
            <option value="">Tất cả phòng ban</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${basePath}-team`}
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Team
          </label>
          <select
            id={`${basePath}-team`}
            name="teamId"
            value={selectedTeam}
            onChange={(event) => {
              setSelectedTeam(event.target.value);
              setSelectedEmployee("");
              submitAfterChange();
            }}
            className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
          >
            <option value="">Tất cả team</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label
            htmlFor={`${basePath}-employee`}
            className="mb-1.5 block text-xs font-bold text-slate-700"
          >
            Nhân viên
          </label>
          <select
            id={`${basePath}-employee`}
            name="employeeId"
            value={selectedEmployee}
            onChange={(event) => {
              setSelectedEmployee(event.target.value);
              submitAfterChange();
            }}
            className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
          >
            <option value="">Tất cả nhân viên</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.full_name}
              </option>
            ))}
          </select>
        </div>

        {selectedView === "range" && (
          <>
            <div className="min-w-0">
              <label
                htmlFor={`${basePath}-from`}
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Từ ngày
              </label>
              <DateFilterInput
                id={`${basePath}-from`}
                name="from"
                value={rangeFrom}
                onChange={(nextFrom) => {
                  setRangeFrom(nextFrom);
                  if (nextFrom && nextFrom > rangeTo) setRangeTo(nextFrom);
                  submitAfterChange();
                }}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor={`${basePath}-to`}
                className="mb-1.5 block text-xs font-bold text-slate-700"
              >
                Đến ngày
              </label>
              <DateFilterInput
                id={`${basePath}-to`}
                name="to"
                value={rangeTo}
                onChange={(nextTo) => {
                  setRangeTo(nextTo);
                  if (nextTo && nextTo < rangeFrom) setRangeFrom(nextTo);
                  submitAfterChange();
                }}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005a3c] sm:text-sm"
              />
            </div>
          </>
        )}
        <div className="flex items-end">
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-900 lg:w-auto"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
