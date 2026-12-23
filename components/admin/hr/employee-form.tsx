"use client";

import { useState, useActionState } from "react";
import { saveEmployeeAction } from "@/lib/admin/actions";
import type { HrDepartment, HrTeam, HrUserRow } from "@/lib/admin/queries";
import type { UserRole } from "@/lib/types/user";
import { ROLE_LABELS } from "@/lib/auth/role-labels";
import Feedback from "@/components/admin/hr/feedback";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import PasswordInput from "@/components/ui/password-input";

export default function EmployeeForm({
  employee,
  departments,
  teams,
  managers,
}: {
  employee?: HrUserRow;
  departments: HrDepartment[];
  teams: HrTeam[];
  managers: Pick<HrUserRow, "id" | "full_name" | "role" | "roles">[];
}) {
  const [state, action] = useActionState(saveEmployeeAction, {});
  const [selectedDepartment, setSelectedDepartment] = useState(
    employee?.department_id || "",
  );
  const [selectedTeam, setSelectedTeam] = useState(employee?.team_id || "");
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(
    employee?.roles?.length
      ? employee.roles
      : [employee?.role || "STAFF"],
  );
  const [ledTeamIds, setLedTeamIds] = useState<string[]>(
    employee?.led_team_ids ?? [],
  );
  const departmentNames = new Map(departments.map((d) => [d.id, d.name]));
  const [primaryRole, setPrimaryRole] = useState<UserRole>(
    employee?.role || "STAFF",
  );
  const availableRoles: UserRole[] = [
    "STAFF",
    "TEAM_LEAD",
    "MANAGER",
    "ACCOUNTANT",
    "SECURITY",
    ...(employee?.roles.includes("ADMIN") ? ["ADMIN" as const] : []),
    ...(employee?.roles.includes("DIRECTOR") ? ["DIRECTOR" as const] : []),
  ];
  const field =
    "mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal";
  return (
    <form action={action} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {employee && <input type="hidden" name="id" value={employee.id} />}
      <label className="text-xs font-semibold text-slate-700">
        Họ tên
        <input
          required
          name="fullName"
          defaultValue={employee?.full_name}
          className={field}
        />
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Email
        <input
          required
          type="email"
          name="email"
          defaultValue={employee?.email}
          className={field}
        />
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Mã nhân viên
        <input
          name="employeeCode"
          defaultValue={employee?.employee_code || ""}
          className={field}
        />
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Tên tài khoản đăng nhập
        <input
          name="loginUsername"
          defaultValue={employee?.login_username || ""}
          placeholder="Ví dụ: hoangdm"
          minLength={1}
          maxLength={100}
          pattern="[A-Za-z0-9._-]+"
          title="Chỉ dùng chữ cái, số, dấu chấm, gạch ngang hoặc gạch dưới"
          className={field}
        />
      </label>
      <fieldset className="text-xs font-semibold text-slate-700">
        <legend>Vai trò chính</legend>
        <select
          name="role"
          value={primaryRole}
          onChange={(event) => setPrimaryRole(event.target.value as UserRole)}
          className={field}
        >
          {selectedRoles.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </select>
      </fieldset>
      <fieldset className="text-xs font-semibold text-slate-700">
        <legend>Vai trò được cấp</legend>
        <div className="mt-1 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 min-[420px]:grid-cols-2">
          {availableRoles.map((role) => (
            <label key={role} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                name="roles"
                value={role}
                checked={selectedRoles.includes(role)}
                onChange={(event) => {
                  const nextRoles = event.target.checked
                    ? [...selectedRoles, role]
                    : selectedRoles.filter((selected) => selected !== role);
                  if (nextRoles.length === 0) return;
                  setSelectedRoles(nextRoles);
                  if (!nextRoles.includes(primaryRole)) {
                    setPrimaryRole(nextRoles[0]);
                  }
                }}
                className="h-4 w-4 accent-[#005a3c]"
              />
              <span>{ROLE_LABELS[role]}</span>
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs font-normal text-slate-500">
          Quyền được cộng dồn. Role chính dùng để hiển thị và phân loại nghiệp vụ.
        </p>
      </fieldset>
      <label className="text-xs font-semibold text-slate-700">
        Chức vụ
        <input
          name="position"
          defaultValue={employee?.position || ""}
          className={field}
        />
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Tăng ca tối đa (sau 18:00)
        <select
          name="overtimeCapMinutes"
          defaultValue={String(employee?.overtime_cap_minutes ?? 60)}
          className={field}
        >
          <option value="60">1 giờ (nhân viên thường)</option>
          <option value="180">3 giờ (lái xe, tạp vụ, bảo vệ)</option>
          <option value="0">Không tính tăng ca</option>
          {employee &&
            ![0, 60, 180].includes(employee.overtime_cap_minutes) && (
              <option value={String(employee.overtime_cap_minutes)}>
                {employee.overtime_cap_minutes} phút
              </option>
            )}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Trạng thái nhân sự
        <select
          name="employmentStatus"
          defaultValue={employee?.employment_status || "ACTIVE"}
          className={field}
        >
          <option value="ACTIVE">Đang làm việc</option>
          <option value="SUSPENDED">Tạm khóa</option>
          <option value="TERMINATED">Nghỉ việc</option>
        </select>
        <input
          type="hidden"
          name="isActive"
          value={
            employee?.employment_status === "ACTIVE" || !employee
              ? "true"
              : "false"
          }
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
          }}
          className={field}
        >
          <option value="">Chưa phân bổ</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Team
        <select
          name="teamId"
          value={selectedTeam}
          onChange={(event) => setSelectedTeam(event.target.value)}
          disabled={!selectedDepartment}
          className={`${field} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
        >
          <option value="">
            {selectedDepartment ? "Chưa phân bổ" : "Chọn phòng ban trước"}
          </option>
          {teams
            .filter((t) => t.department_id === selectedDepartment)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-700">
        Quản lý trực tiếp
        <select
          name="managerId"
          defaultValue={employee?.manager_id || ""}
          className={field}
        >
          <option value="">Không có</option>
          {managers
            .filter((m) => m.id !== employee?.id)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name} · {m.roles.map((role) => ROLE_LABELS[role]).join(", ")}
              </option>
            ))}
        </select>
      </label>
      {selectedRoles.includes("TEAM_LEAD") && (
        <fieldset className="text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
          <legend>Team phụ trách (Trưởng nhóm)</legend>
          {teams.length === 0 ? (
            <p className="mt-1 text-xs font-normal text-slate-500">
              Chưa có team nào.
            </p>
          ) : (
            <div className="mt-1 grid max-h-60 grid-cols-1 gap-x-4 overflow-y-auto rounded-lg border border-slate-200 p-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
              {teams.map((t) => (
                <label key={t.id} className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    name="ledTeamIds"
                    value={t.id}
                    checked={ledTeamIds.includes(t.id)}
                    onChange={(event) =>
                      setLedTeamIds((current) =>
                        event.target.checked
                          ? [...current, t.id]
                          : current.filter((id) => id !== t.id),
                      )
                    }
                    className="h-4 w-4 shrink-0 accent-[#005a3c]"
                  />
                  <span className="min-w-0 break-words">
                    {t.name}
                    {t.department_id && departmentNames.get(t.department_id) && (
                      <span className="font-normal text-slate-500">
                        {" "}· {departmentNames.get(t.department_id)}
                      </span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          )}
          <p className="mt-1 text-xs font-normal text-slate-500">
            Trưởng nhóm xem dữ liệu, duyệt đơn ra ngoài và nhận thông báo của
            thành viên các team được chọn.
          </p>
        </fieldset>
      )}
      <label className="text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
        {employee
          ? "Đặt mật khẩu mới (để trống nếu không đổi)"
          : "Mật khẩu khởi tạo"}
        <PasswordInput
          name="password"
          minLength={8}
          maxLength={72}
          required={!employee}
          autoComplete="new-password"
          className={field}
        />
      </label>
      <div className="sm:col-span-2 lg:col-span-3">
        <PendingSubmitButton className="min-h-11 w-full rounded-lg bg-[#005a3c] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#044e3f] sm:min-h-10 sm:w-auto">
          {employee ? "Lưu hồ sơ" : "Tạo tài khoản"}
        </PendingSubmitButton>
        <Feedback state={state} />
      </div>
    </form>
  );
}
