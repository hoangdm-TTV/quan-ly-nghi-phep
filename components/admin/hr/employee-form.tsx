"use client";

import { useFormState } from "react-dom";
import { useState } from "react";
import { saveEmployeeAction } from "@/lib/admin/actions";
import type { HrDepartment, HrTeam, HrUserRow } from "@/lib/admin/queries";
import Feedback from "@/components/admin/hr/feedback";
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
  managers: Pick<HrUserRow, "id" | "full_name" | "role">[];
}) {
  const [state, action] = useFormState(saveEmployeeAction, {});
  const [selectedDepartment, setSelectedDepartment] = useState(
    employee?.department_id || "",
  );
  const [selectedTeam, setSelectedTeam] = useState(employee?.team_id || "");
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
      <label className="text-xs font-semibold text-slate-700">
        Vai trò
        <select
          name="role"
          defaultValue={employee?.role || "STAFF"}
          className={field}
        >
          <option value="STAFF">Nhân viên</option>
          <option value="TEAM_LEAD">Trưởng nhóm</option>
          <option value="MANAGER">Trưởng phòng</option>
          <option value="ACCOUNTANT">Kế toán</option>
          <option value="SECURITY">Bảo vệ</option>
          {employee?.role === "ADMIN" && (
            <option value="ADMIN">Quản trị hệ thống</option>
          )}
          {employee?.role === "DIRECTOR" && (
            <option value="DIRECTOR">Giám đốc</option>
          )}
        </select>
      </label>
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
                {m.full_name} · {m.role}
              </option>
            ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">
        {employee
          ? "Đặt mật khẩu mới (để trống nếu không đổi)"
          : "Mật khẩu khởi tạo"}
        <PasswordInput
          name="password"
          minLength={6}
          maxLength={72}
          required={!employee}
          autoComplete="new-password"
          className={field}
        />
      </label>
      <div className="sm:col-span-2 lg:col-span-3">
        <button className="min-h-11 w-full rounded-lg bg-[#005a3c] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#044e3f] sm:min-h-10 sm:w-auto">
          {employee ? "Lưu hồ sơ" : "Tạo tài khoản"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
