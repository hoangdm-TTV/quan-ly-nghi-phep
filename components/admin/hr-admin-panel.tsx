"use client";

import type {
  HrDepartment,
  HrTeam,
  HrUserRow,
  HrLeaveEntitlement,
} from "@/lib/admin/queries";
import Link from "next/link";
import PaginationControls from "@/components/shared/pagination-controls";
import EmployeeForm from "@/components/admin/hr/employee-form";
import { DepartmentForm, DepartmentRow } from "@/components/admin/hr/department-section";
import { TeamForm, TeamRow } from "@/components/admin/hr/team-section";
import EntitlementForm from "@/components/admin/hr/entitlement-form";
import DeleteEmployeeForm from "@/components/admin/hr/delete-employee-form";
import EmployeeDirectoryFilters from "@/components/employees/employee-directory-filters";
import type { EmploymentStatus } from "@/lib/employees/filters";
import { ROLE_LABELS } from "@/lib/auth/role-labels";

export default function HrAdminPanel({
  users,
  managers,
  departments,
  teams,
  positions,
  entitlements,
  year,
  total,
  hasNext,
  page,
  pageSize,
  filters,
  section,
}: {
  users: HrUserRow[];
  managers: Pick<HrUserRow, "id" | "full_name" | "role" | "roles">[];
  departments: HrDepartment[];
  teams: HrTeam[];
  positions: string[];
  entitlements: HrLeaveEntitlement[];
  year: number;
  total: number;
  hasNext: boolean;
  page: number;
  pageSize: number;
  filters: {
    q: string;
    departmentId: string;
    teamId: string;
    position: string;
    unassignedOnly: boolean;
    employmentStatus?: EmploymentStatus;
  };
  section: string;
}) {
  const sectionLink = (value: string) => `/admin/hr?section=${value}`;
  const navClass = (value: string) =>
    `inline-flex min-h-11 items-center rounded-lg px-3 py-2 text-sm font-semibold sm:min-h-0 ${section === value ? "bg-[#005a3c] text-white" : "border border-slate-200 bg-white text-slate-700"}`;
  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-2" aria-label="Các phần quản trị">
        <Link prefetch={false} className={navClass("employees")} href={sectionLink("employees")}>
          Nhân viên
        </Link>
        <Link
          prefetch={false}
          className={navClass("organization")}
          href={sectionLink("organization")}
        >
          Phòng ban & team
        </Link>
        <Link prefetch={false} className={navClass("leave")} href={sectionLink("leave")}>
          Hạn mức nghỉ phép
        </Link>
      </nav>
      {section === "employees" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <details>
            <summary className="cursor-pointer text-base font-bold text-slate-900">
              + Thêm nhân viên và tạo tài khoản
            </summary>
            <p className="mb-4 mt-2 text-xs text-slate-500">
              Tạo hồ sơ và tài khoản đăng nhập cùng lúc. Mật khẩu khởi tạo cần
              tối thiểu 8 ký tự.
            </p>
            <EmployeeForm
              departments={departments}
              teams={teams}
              managers={managers}
            />
          </details>
        </section>
      )}

      {section === "employees" && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 p-4 sm:p-5">
            <h2 className="text-base font-bold text-slate-900">
              Danh sách nhân viên{" "}
              <span className="text-sm font-medium text-slate-500">
                ({total})
              </span>
            </h2>
            <EmployeeDirectoryFilters
              q={filters.q}
              departmentId={filters.departmentId}
              teamId={filters.teamId}
              position={filters.position}
              unassignedOnly={filters.unassignedOnly}
              employmentStatus={filters.employmentStatus || ""}
              pageSize={pageSize}
              departments={departments}
              teams={teams}
              positions={positions}
              basePath="/admin/hr"
              hiddenFields={{ section: "employees" }}
            />
          </div>
          <div className="divide-y divide-slate-100">
            {users.map((employee) => (
              <details key={employee.id} className="group px-4 py-3 sm:px-5">
                <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {employee.full_name}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {employee.employee_code || "Chưa có mã"} ·{" "}
                      {employee.email}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${employee.is_active ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
                  >
                    {employee.is_active ? "Đang hoạt động" : "Đã khóa"}
                  </span>
                  <span className="w-full min-w-0 break-words text-xs text-slate-500 sm:w-auto">
                    {employee.department_name || "Chưa phân phòng ban"} ·{" "}
                    {employee.team_name || "Chưa phân team"} · Vai trò:{" "}
                    {employee.roles
                      .map((role) =>
                        role === employee.role
                          ? `${ROLE_LABELS[role]} (chính)`
                          : ROLE_LABELS[role],
                      )
                      .join(", ")}
                  </span>
                </summary>
                <div className="border-t border-slate-100 pt-4 mt-3">
                  <EmployeeForm
                    employee={employee}
                    departments={departments}
                    teams={teams}
                    managers={managers}
                  />
                </div>
                <DeleteEmployeeForm employee={employee} />
              </details>
            ))}
            {!users.length && (
              <p className="p-8 text-center text-sm text-slate-500">
                Không tìm thấy nhân viên phù hợp.
              </p>
            )}
          </div>
          <PaginationControls
            basePath="/admin/hr"
            params={{
              section: "employees",
              q: filters.q || undefined,
              departmentId: filters.departmentId || undefined,
              teamId: filters.teamId || undefined,
              position: filters.position || undefined,
              unassignedOnly: filters.unassignedOnly ? "true" : undefined,
              employmentStatus: filters.employmentStatus,
            }}
            page={page}
            pageSize={pageSize}
            total={total}
            hasNext={hasNext}
          />
        </section>
      )}

      {section === "organization" && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-bold text-slate-900">Phòng ban</h2>
            <DepartmentForm />
            {departments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">Chưa có phòng ban nào. Thêm phòng ban đầu tiên ở ô phía trên.</p>
            ) : (
              departments.map((d) => (
                <DepartmentRow key={d.id} department={d} />
              ))
            )}
          </section>
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-bold text-slate-900">Team</h2>
            <TeamForm departments={departments} />
            {teams.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">{departments.length === 0 ? "Cần tạo phòng ban trước khi thêm team." : "Chưa có team nào."}</p>
            ) : (
              teams.map((t) => (
                <TeamRow key={t.id} team={t} departments={departments} />
              ))
            )}
          </section>
        </div>
      )}

      {section === "leave" && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Hạn mức nghỉ phép năm {year}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Hạn mức được áp dụng khi nhân viên tạo hoặc sửa đơn. Chưa thiết
              lập hạn mức thì giữ luồng cũ; đặt 0 ngày sẽ không cấp phép nghỉ
              trong năm đó.
            </p>
          </div>
          {entitlements.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">Chưa có nhân viên đang làm việc để thiết lập hạn mức.</p>
          ) : (
            entitlements.map((employee) => (
              <EntitlementForm
                // Đổi năm phải nạp lại ô hạn mức, nếu không sẽ lưu số của năm cũ vào năm mới.
                key={`${year}:${employee.user_id}`}
                employee={employee}
                year={year}
              />
            ))
          )}
        </section>
      )}
    </div>
  );
}
