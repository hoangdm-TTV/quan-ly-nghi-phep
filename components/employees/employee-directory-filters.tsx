"use client";

import { useRef, useState } from "react";
import Form from "next/form";
import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import Button from "@/components/ui/button";
import { useLiveSearch } from "@/components/shared/use-live-search";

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
  const teamRef = useRef<HTMLSelectElement>(null);
  const { search, setSearch, markSubmitted } = useLiveSearch(q, formRef, "unassignedOnly");
  const availableTeams = departmentId
    ? teams.filter((team) => team.department_id === departmentId)
    : teams;
  const hasFilters = Boolean(
    q ||
      departmentId ||
      teamId ||
      position ||
      unassignedOnly ||
      employmentStatus ||
      missingEntitlementYear,
  );
  const activeCount = [departmentId, teamId, position, unassignedOnly, employmentStatus].filter(Boolean).length;
  // Điện thoại: chỉ hiện ô tìm, các ô lọc mở ra khi cần (vẫn nằm trong form nên không mất giá trị).
  const [isOpen, setIsOpen] = useState(activeCount > 0);
  const collapsed = isOpen ? "" : "max-sm:hidden";
  const hiddenQuery = new URLSearchParams(hiddenFields).toString();
  const resetHref = hiddenQuery ? `${basePath}?${hiddenQuery}` : basePath;
  const selectClass =
    "min-h-11 mouse:min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800";

  const submitOnChange = () => {
    window.setTimeout(() => formRef.current?.requestSubmit(), 0);
  };

  return (
    <Form
      ref={formRef}
      action={basePath}
      scroll={false}
      prefetch={false}
      onSubmit={markSubmitted}
      className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 xl:grid-cols-4"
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
      <div className="flex items-end gap-2 sm:col-span-2">
      <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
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
        <Button
          variant="secondary"
          icon={SlidersHorizontal}
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="shrink-0 sm:hidden"
        >
          Lọc{activeCount > 0 && ` (${activeCount})`}
        </Button>
      </div>
      <label className={`text-xs font-semibold text-slate-700 ${collapsed}`}>
        Phòng ban
        <select
          key={departmentId}
          name="departmentId"
          defaultValue={departmentId}
          onChange={() => {
            // Team cũ không thuộc phòng ban mới.
            if (teamRef.current) teamRef.current.value = "";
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
      <label className={`text-xs font-semibold text-slate-700 ${collapsed}`}>
        Team
        <select
          key={`${departmentId}:${teamId}`}
          ref={teamRef}
          name="teamId"
          defaultValue={teamId}
          onChange={submitOnChange}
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
      <label className={`text-xs font-semibold text-slate-700 ${collapsed}`}>
        Chức vụ
        <select
          key={position}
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
      <label className={`text-xs font-semibold text-slate-700 ${collapsed}`}>
        Trạng thái nhân sự
        <select
          key={employmentStatus}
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
      <label className={`flex min-h-11 mouse:min-h-10 items-center gap-2 self-end rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 ${collapsed}`}>
        <input
          key={String(unassignedOnly)}
          type="checkbox"
          name="unassignedOnly"
          value="true"
          defaultChecked={unassignedOnly}
          onChange={submitOnChange}
          className="h-4 w-4 rounded border-amber-400 text-amber-700 focus:ring-amber-500"
        />
        Thiếu phòng ban hoặc team
      </label>
      <div className={`flex gap-2 self-end ${collapsed}`}>
        <button
          type="submit"
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark mouse:min-h-10 sm:flex-none"
        >
          <Search className="h-4 w-4" />
          Tìm
        </button>
        {hasFilters && (
          <Link
            href={resetHref}
            scroll={false}
            prefetch={false}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-sm font-semibold text-slate-700 mouse:min-h-10 sm:flex-none"
          >
            Xóa lọc
          </Link>
        )}
      </div>
    </Form>
  );
}
