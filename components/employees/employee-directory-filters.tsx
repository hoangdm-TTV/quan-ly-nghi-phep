"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";

export type FilterOption = { id: string; name: string };
export type FilterTeamOption = FilterOption & { department_id: string | null };

type Props = {
  q: string;
  departmentId: string;
  teamId: string;
  position: string;
  unassignedOnly: boolean;
  employmentStatus: string;
  missingEntitlementYear?: number;
  pageSize: number;
  departments: FilterOption[];
  teams: FilterTeamOption[];
  positions: string[];
  /** Đường dẫn trang chứa bộ lọc; dùng cho nút "Xóa lọc". Mặc định /employees. */
  basePath?: string;
  /** Tham số cố định cần giữ khi lọc (vd. section=employees ở trang Quản trị nhân sự). */
  hiddenFields?: Record<string, string>;
};

export default function EmployeeDirectoryFilters({
  q,
  departmentId,
  teamId,
  position,
  unassignedOnly,
  employmentStatus,
  missingEntitlementYear,
  pageSize,
  departments,
  teams,
  positions,
  basePath = "/employees",
  hiddenFields = {},
}: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const [selectedDepartment, setSelectedDepartment] = useState(departmentId);
  const [selectedTeam, setSelectedTeam] = useState(teamId);
  const [search, setSearch] = useState(q);
  const lastSubmittedSearch = useRef(q);
  const availableTeams = selectedDepartment
    ? teams.filter((team) => team.department_id === selectedDepartment)
    : teams;
  const hasFilters = Boolean(
    q ||
      selectedDepartment ||
      selectedTeam ||
      position ||
      unassignedOnly ||
      employmentStatus ||
      missingEntitlementYear,
  );
  const hiddenQuery = new URLSearchParams(hiddenFields).toString();
  const resetHref = hiddenQuery ? `${basePath}?${hiddenQuery}` : basePath;
  const selectClass =
    "min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800";

  const submitOnChange = () => {
    window.setTimeout(() => formRef.current?.requestSubmit(), 0);
  };

  useEffect(() => {
    const normalizedSearch = search.trim();
    if (normalizedSearch === lastSubmittedSearch.current) return;

    const timeout = window.setTimeout(() => {
      lastSubmittedSearch.current = normalizedSearch;
      const params = new URLSearchParams(window.location.search);
      if (normalizedSearch) params.set("q", normalizedSearch);
      else params.delete("q");
      params.delete("page");
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [pathname, router, search]);

  return (
    <form
      ref={formRef}
      method="get"
      className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {Object.entries(hiddenFields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {missingEntitlementYear && (
        <input
          type="hidden"
          name="missingEntitlementYear"
          value={missingEntitlementYear}
        />
      )}
      <input type="hidden" name="pageSize" value={pageSize} />
      <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
        Tìm nhân viên
        <input
          name="q"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
          placeholder="Tên, email, mã NV hoặc chức vụ"
          className={`${selectClass} mt-1`}
        />
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Phòng ban
        <select
          name="departmentId"
          value={selectedDepartment}
          onChange={(event) => {
            setSelectedDepartment(event.target.value);
            setSelectedTeam("");
            submitOnChange();
          }}
          className={`${selectClass} mt-1`}
        >
          <option value="">Tất cả phòng ban</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
          <option value="__UNASSIGNED__">Chưa phân phòng ban</option>
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Team
        <select
          name="teamId"
          value={selectedTeam}
          onChange={(event) => {
            setSelectedTeam(event.target.value);
            submitOnChange();
          }}
          className={`${selectClass} mt-1`}
        >
          <option value="">Tất cả team</option>
          <option value="__UNASSIGNED__">Chưa phân team</option>
          {availableTeams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Chức vụ
        <select
          name="position"
          defaultValue={position}
          onChange={submitOnChange}
          className={`${selectClass} mt-1`}
        >
          <option value="">Mọi chức vụ</option>
          {positions.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
          <option value="__UNASSIGNED__">Chưa cập nhật chức vụ</option>
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Trạng thái nhân sự
        <select
          name="employmentStatus"
          defaultValue={employmentStatus}
          onChange={submitOnChange}
          className={`${selectClass} mt-1`}
        >
          <option value="">Mọi trạng thái</option>
          <option value="ACTIVE">Đang làm việc</option>
          <option value="SUSPENDED">Tạm khóa</option>
          <option value="TERMINATED">Đã nghỉ việc</option>
        </select>
      </label>
      <label className="flex min-h-10 items-center gap-2 self-end rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
        <input
          type="checkbox"
          name="unassignedOnly"
          value="true"
          defaultChecked={unassignedOnly}
          onChange={submitOnChange}
          className="h-4 w-4 rounded border-amber-400 text-amber-700 focus:ring-amber-500"
        />
        Thiếu phòng ban hoặc team
      </label>
      <div className="flex gap-2 self-end">
        <button
          type="submit"
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#005a3c] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#044e3f] sm:min-h-10 sm:flex-none"
        >
          <Search className="h-4 w-4" />
          Tìm
        </button>
        {hasFilters && (
          <a
            href={resetHref}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-sm font-semibold text-slate-700 sm:min-h-10 sm:flex-none"
          >
            Xóa lọc
          </a>
        )}
      </div>
    </form>
  );
}
