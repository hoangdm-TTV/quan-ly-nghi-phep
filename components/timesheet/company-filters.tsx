"use client";

import { useRef } from "react";
import Form from "next/form";
import Link from "next/link";
import { Search } from "lucide-react";
import { useLiveSearch } from "@/components/shared/use-live-search";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import type { TeamOption } from "@/lib/timesheet/company-filter";
import { MAX_HOURS_OFF, type DiligenceFilter } from "@/lib/timesheet/diligence";
import Button, { buttonClassName } from "@/components/ui/button";

const fieldClass =
  "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 sm:min-h-10";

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
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const teamRef = useRef<HTMLSelectElement>(null);
  const availableTeams = departmentId ? teams.filter((team) => team.department_id === departmentId) : teams;
  const { search, setSearch, markSubmitted } = useLiveSearch(q, formRef);
  const submit = () => formRef.current?.requestSubmit();
  const resetQuery = new URLSearchParams({ month, ...(isDraft ? { draft: "1" } : {}), pageSize: String(pageSize) });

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
      <input type="hidden" name="pageSize" value={pageSize} />
      <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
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
      <label className="text-xs font-semibold text-slate-700">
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
      <label className="text-xs font-semibold text-slate-700">
        Bộ phận (theo file công)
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
      {diligence !== null && (
        <label className="text-xs font-semibold text-slate-700">
          Chuyên cần
          <select key={diligence} name="diligence" defaultValue={diligence} onChange={submit} className={fieldClass}>
            <option value="">Tất cả</option>
            <option value="yes">Có (nghỉ không quá {MAX_HOURS_OFF} giờ)</option>
            <option value="no">Không (nghỉ quá {MAX_HOURS_OFF} giờ)</option>
          </select>
        </label>
      )}
      <div className="flex gap-2 self-end">
        <Button type="submit" icon={Search}>
          Tìm
        </Button>
        {(q || departmentId || teamId || section || unlinkedOnly || diligence) && (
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
