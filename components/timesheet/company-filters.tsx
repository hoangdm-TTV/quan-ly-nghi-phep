"use client";

import { useRef, useState } from "react";
import Form from "next/form";
import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { useLiveSearch } from "@/components/shared/use-live-search";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import type { TeamOption } from "@/lib/timesheet/company-filter";
import { MAX_HOURS_OFF, type DiligenceFilter } from "@/lib/timesheet/diligence";
import Button, { buttonClassName } from "@/components/ui/button";

const fieldClass =
  "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 mouse:min-h-10";

/** Bộ lọc bảng công công ty: ngừng gõ hoặc đổi lựa chọn là lọc ngay. */
export default function CompanyTimesheetFilters({
  basePath,
  q,
  departmentId,
  teamId,
  section,
  unlinkedOnly,
  diligence,
  departments,
  teams,
  sections,
  pageSize,
  month,
  isDraft,
  view,
}: {
  basePath: string;
  q: string;
  departmentId: string;
  teamId: string;
  section: string;
  unlinkedOnly: boolean;
  /** null: tháng chưa có số công nên không lọc được chuyên cần. */
  diligence: DiligenceFilter | null;
  departments: Array<{ id: string; name: string }>;
  teams: TeamOption[];
  sections: Array<{ id: string; name: string }>;
  pageSize: number;
  month: string;
  isDraft: boolean;
  /** Kiểu xem đang chọn, giữ lại khi lọc. */
  view?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const teamRef = useRef<HTMLSelectElement>(null);
  const availableTeams = departmentId ? teams.filter((team) => team.department_id === departmentId) : teams;
  const { search, setSearch, markSubmitted } = useLiveSearch(q, formRef);
  const activeCount = [departmentId, teamId, section, unlinkedOnly, diligence].filter(Boolean).length;
  // Điện thoại: chỉ hiện ô tìm, các ô lọc mở ra khi cần (vẫn nằm trong form nên không mất giá trị).
  const [isOpen, setIsOpen] = useState(activeCount > 0);
  const collapsed = isOpen ? "" : "max-sm:hidden";
  const submit = () => formRef.current?.requestSubmit();
  const resetQuery = new URLSearchParams({ month, ...(isDraft ? { draft: "1" } : {}), ...(view ? { view } : {}), pageSize: String(pageSize) });

  return (
    <Form
      ref={formRef}
      action={basePath}
      scroll={false}
      prefetch={false}
      onSubmit={markSubmitted}
      className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      <input type="hidden" name="month" value={month} />
      {isDraft && <input type="hidden" name="draft" value="1" />}
      {view && <input type="hidden" name="view" value={view} />}
      <input type="hidden" name="pageSize" value={pageSize} />
      <div className="flex items-end gap-2 sm:col-span-2">
        <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
          Tìm nhân viên
          <input
            name="q"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            maxLength={100}
            placeholder="Tên, mã, bộ phận"
            className={fieldClass}
          />
        </label>
        <Button
          type="button"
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
            submit();
          }}
          className={fieldClass}
        >
          <option value="">Tất cả phòng ban</option>
          {departments.map(({ id, name }) => (
            <option key={id} value={id}>{name}</option>
          ))}
          <option value={UNASSIGNED_FILTER}>Chưa phân phòng ban</option>
        </select>
      </label>
      <label className={`text-xs font-semibold text-slate-700 ${collapsed}`}>
        Team
        <select
          key={`${departmentId}:${teamId}`}
          ref={teamRef}
          name="teamId"
          defaultValue={teamId}
          onChange={submit}
          className={fieldClass}
        >
          <option value="">Tất cả team</option>
          {availableTeams.map(({ id, name }) => (
            <option key={id} value={id}>{name}</option>
          ))}
          <option value={UNASSIGNED_FILTER}>Chưa phân team</option>
        </select>
      </label>
      <label className={`text-xs font-semibold text-slate-700 ${collapsed}`}>
        Bộ phận (theo file công)
        <select key={section} name="section" defaultValue={section} onChange={submit} className={fieldClass}>
          <option value="">Tất cả bộ phận</option>
          {sections.map(({ id, name }) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
      </label>
      <label className={`text-xs font-semibold text-slate-700 ${collapsed}`}>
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
      {diligence !== null && (
        <label className={`text-xs font-semibold text-slate-700 ${collapsed}`}>
          Chuyên cần
          <select key={diligence} name="diligence" defaultValue={diligence} onChange={submit} className={fieldClass}>
            <option value="">Tất cả</option>
            <option value="yes">Có (nghỉ không quá {MAX_HOURS_OFF} giờ)</option>
            <option value="no">Không (nghỉ quá {MAX_HOURS_OFF} giờ)</option>
          </select>
        </label>
      )}
      <div className={`flex gap-2 self-end ${collapsed}`}>
        <Button type="submit" icon={Search}>
          Tìm
        </Button>
        {(q || activeCount > 0) && (
          <Link
            href={`${basePath}?${resetQuery}`}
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
