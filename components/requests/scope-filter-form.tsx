"use client";

import { useRef, useState } from "react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import type { DashboardDateFilterSelection } from "@/lib/dashboard/report-filter-options";
import {
  PeriodRangeFields,
  PeriodValueField,
  PeriodViewField,
  type PeriodFieldRenderer,
} from "@/components/shared/period-fields";
import EmployeeCombobox from "@/components/shared/employee-combobox";
import remountOnUrlChange from "@/components/shared/remount-on-url-change";

const scopeFilterControlClassName =
  "min-h-11 mouse:min-h-10 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand sm:text-sm";

const renderScopeField: PeriodFieldRenderer = ({ id, label, control }) => (
  <div className="min-w-0">
    <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-slate-700">
      {label}
    </label>
    {control}
  </div>
);

type Option = { id: string; name: string };
type UserOption = { id: string; full_name: string; role: string };

type Props = {
  basePath: "/leave" | "/out-office";
  status?: string;
  departmentId?: string;
  teamId?: string;
  employeeId?: string;
  /** Số dòng mỗi trang đang chọn, giữ nguyên khi lọc. */
  pageSize?: string;
  dateFilter: DashboardDateFilterSelection;
  departments: Option[];
  teams: Array<Option & { department_id: string | null }>;
  users: UserOption[];
};

function ScopeFilterForm({
  basePath,
  status,
  departmentId = "",
  teamId = "",
  employeeId = "",
  pageSize,
  dateFilter,
  departments,
  teams,
  users,
}: Props) {
  const router = useRouter();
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
    if (pageSize) params.set("pageSize", pageSize);
    router.push(`${basePath}?${params.toString()}`, { scroll: false });
  };

  const hasFilters = Boolean(
    selectedDepartment ||
      selectedTeam ||
      selectedEmployee ||
      dateFilter.view !== "all",
  );

  return (
    <div className="space-y-2">
      <div className="hidden items-center justify-between gap-3 sm:flex">
        <div>
          <p className="text-sm font-bold text-slate-800">Bộ lọc danh sách</p>
          <p className="text-xs text-slate-500">
            Chọn điều kiện, hệ thống sẽ tự động cập nhật kết quả.
          </p>
        </div>
        {hasFilters && (
          <span className="text-xs font-semibold text-brand">
            Đang áp dụng bộ lọc
          </span>
        )}
      </div>
      <Form
        ref={formRef}
        action={basePath}
        scroll={false}
        prefetch={false}
        className="grid grid-cols-1 gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:grid-cols-2 sm:p-5 lg:grid-cols-3 xl:grid-cols-7"
      >
        <input type="hidden" name="tab" value="scope" />
        {pageSize && <input type="hidden" name="pageSize" value={pageSize} />}
        {status && status !== "ALL" && (
          <input type="hidden" name="status" value={status} />
        )}

        <PeriodViewField
          id={`${basePath}-view`}
          view={selectedView}
          onViewChange={(view) => {
            setSelectedView(view);
            submitAfterChange();
          }}
          controlClassName={scopeFilterControlClassName}
          renderField={renderScopeField}
        />

        <PeriodValueField
          view={selectedView}
          ids={{
            dayDate: `${basePath}-day-date`,
            weekDate: `${basePath}-week-date`,
            month: `${basePath}-month`,
            year: `${basePath}-year`,
          }}
          dayDate={{
            value: dayDate,
            onChange: (value) => {
              setDayDate(value);
              submitAfterChange();
            },
          }}
          weekDate={{
            value: weekDate,
            onChange: (value) => {
              setWeekDate(value);
              submitAfterChange();
            },
          }}
          month={{ defaultValue: dateFilter.month, onChange: submitAfterChange }}
          year={{ defaultValue: dateFilter.year, onChange: submitAfterChange }}
          controlClassName={scopeFilterControlClassName}
          renderField={renderScopeField}
        />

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
            className={scopeFilterControlClassName}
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
            className={scopeFilterControlClassName}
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
          <EmployeeCombobox
            id={`${basePath}-employee`}
            users={users}
            value={selectedEmployee}
            onChange={(next) => {
              setSelectedEmployee(next);
              submitAfterChange();
            }}
            className={scopeFilterControlClassName}
          />
        </div>

        {selectedView === "range" && (
          <PeriodRangeFields
            ids={{ from: `${basePath}-from`, to: `${basePath}-to` }}
            range={{ fromDate: rangeFrom, toDate: rangeTo }}
            onRangeChange={(range) => {
              setRangeFrom(range.fromDate);
              setRangeTo(range.toDate);
              submitAfterChange();
            }}
            controlClassName={scopeFilterControlClassName}
            renderField={renderScopeField}
          />
        )}
        <div className="flex items-end">
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="h-11 mouse:h-10 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-slate-900 lg:w-auto"
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </Form>
    </div>
  );
}

export default remountOnUrlChange(ScopeFilterForm, (props) => [
  props.departmentId,
  props.teamId,
  props.employeeId,
  props.dateFilter,
]);
