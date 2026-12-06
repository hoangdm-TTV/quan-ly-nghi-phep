"use client";

import { useEffect, useRef, useState } from "react";
import type { HrDepartment, HrTeam } from "@/lib/admin/queries";

export default function EmployeeFilters({
  departments,
  teams,
  filters,
  pageSize,
}: {
  departments: HrDepartment[];
  teams: HrTeam[];
  filters: { q: string; department: string; team: string; status: string };
  pageSize: number;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [search, setSearch] = useState(filters.q);
  const [selectedDepartment, setSelectedDepartment] = useState(filters.department);
  const [selectedTeam, setSelectedTeam] = useState(filters.team);
  const lastSubmittedSearch = useRef(filters.q);
  const activeCount = [
    filters.q,
    selectedDepartment,
    selectedTeam,
    filters.status,
  ].filter(Boolean).length;
  const availableTeams = selectedDepartment
    ? teams.filter((team) => team.department_id === selectedDepartment)
    : teams;

  useEffect(() => {
    if (search === lastSubmittedSearch.current) return;
    const timeout = window.setTimeout(
      () => formRef.current?.requestSubmit(),
      400,
    );
    return () => window.clearTimeout(timeout);
  }, [search]);

  const submitSearch = () => {
    lastSubmittedSearch.current = search;
  };

  const selectClass =
    "w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100";
  const labelClass = "mb-1.5 block text-xs font-bold text-slate-700";
  return (
    <div className="mt-4 rounded-2xl bg-slate-100/80 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Bộ lọc danh sách</h3>
          <p className="mt-1 text-xs text-slate-500">
            Chọn điều kiện, danh sách sẽ tự động cập nhật.
          </p>
        </div>
        <span
          className={`pt-1 text-xs font-semibold ${activeCount ? "text-emerald-800" : "text-slate-500"}`}
          aria-live="polite"
        >
          {activeCount
            ? `Đang áp dụng ${activeCount} bộ lọc`
            : "Chưa áp dụng bộ lọc"}
        </span>
      </div>
      <form
        ref={formRef}
        method="get"
        onSubmit={submitSearch}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        <input type="hidden" name="section" value="employees" />
        <input type="hidden" name="pageSize" value={pageSize} />
        <label className={labelClass}>
          Tìm nhân viên
          <input
            name="q"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tên, email hoặc mã NV"
            className={`${selectClass} mt-1 font-normal`}
          />
        </label>
        <label className={labelClass}>
          Phòng ban
          <select
            name="department"
            value={selectedDepartment}
            onChange={(event) => {
              setSelectedDepartment(event.target.value);
              setSelectedTeam("");
              event.currentTarget.form?.requestSubmit();
            }}
            className={`${selectClass} mt-1 font-normal`}
          >
            <option value="">Tất cả phòng ban</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Team
          <select
            name="team"
            value={selectedTeam}
            onChange={(event) => {
              setSelectedTeam(event.target.value);
              event.currentTarget.form?.requestSubmit();
            }}
            className={`${selectClass} mt-1 font-normal`}
          >
            <option value="">Tất cả team</option>
            {availableTeams
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </label>
        <label className={labelClass}>
          Trạng thái nhân sự
          <select
            name="status"
            defaultValue={filters.status}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
            className={`${selectClass} mt-1 font-normal`}
          >
            <option value="">Mọi trạng thái</option>
            <option value="active">Đang làm việc</option>
            <option value="suspended">Tạm khóa</option>
            <option value="terminated">Nghỉ việc</option>
          </select>
        </label>
        <div className="flex items-end">
          <a
            href="/admin/hr?section=employees"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Xóa bộ lọc
          </a>
        </div>
      </form>
    </div>
  );
}
