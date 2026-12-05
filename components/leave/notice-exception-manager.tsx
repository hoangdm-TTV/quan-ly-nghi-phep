"use client";

import { useFormState } from "react-dom";
import {
  grantLeaveNoticeExceptionAction,
  LeaveNoticeExceptionActionState,
} from "@/lib/leave/actions";

type EmployeeOption = {
  id: string;
  full_name: string;
  employee_code: string | null;
};

type ActiveGrant = {
  id: string;
  employee_name: string;
  employee_code: string | null;
  leave_start_date: string;
  reason: string;
  granted_by_name: string;
  created_at: Date;
  expires_at: Date;
};

function formatDate(value: string | Date) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

export default function NoticeExceptionManager({
  employees,
  grants,
  today,
}: {
  employees: EmployeeOption[];
  grants: ActiveGrant[];
  today: string;
}) {
  const [state, action] = useFormState<
    LeaveNoticeExceptionActionState | null,
    FormData
  >(grantLeaveNoticeExceptionAction, {});

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-black text-slate-900">
          Mở ngoại lệ báo trước
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Cấp quyền một lần cho đúng nhân viên và ngày bắt đầu nghỉ. Quyền tự
          hết hạn vào cuối ngày nghỉ đã chọn và không thay đổi bước duyệt đơn.
        </p>

        <form action={action} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">
            Nhân viên
            <select
              name="employeeId"
              required
              defaultValue=""
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="" disabled>
                Chọn nhân viên
              </option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.full_name}
                  {employee.employee_code ? ` · ${employee.employee_code}` : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Ngày bắt đầu nghỉ
            <input
              name="leaveStartDate"
              type="date"
              required
              min={today}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Lý do mở ngoại lệ
            <textarea
              name="reason"
              required
              minLength={5}
              maxLength={1000}
              rows={3}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              placeholder="Ghi rõ lý do đột xuất cần cấp ngoại lệ..."
            />
          </label>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={employees.length === 0}
              className="rounded-lg bg-[#005a3c] px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Mở quyền nộp một đơn
            </button>
            {state?.error && (
              <p className="mt-2 text-sm text-rose-700">{state.error}</p>
            )}
            {state?.success && (
              <p className="mt-2 text-sm text-emerald-700">{state.success}</p>
            )}
            {employees.length === 0 && (
              <p className="mt-2 text-sm text-slate-500">
                Không có nhân viên đang hoạt động để cấp ngoại lệ.
              </p>
            )}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-black text-slate-900">
          Ngoại lệ đang mở ({grants.length})
        </h2>
        {grants.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Hiện không có ngoại lệ nào đang chờ sử dụng.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="pb-2 pr-4">Nhân viên</th>
                  <th className="pb-2 pr-4">Ngày nghỉ</th>
                  <th className="pb-2 pr-4">Lý do</th>
                  <th className="pb-2 pr-4">Người mở</th>
                  <th className="pb-2">Hết hạn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {grants.map((grant) => (
                  <tr key={grant.id} className="align-top">
                    <td className="py-3 pr-4 font-semibold text-slate-800">
                      {grant.employee_name}
                      {grant.employee_code && (
                        <span className="block text-xs font-normal text-slate-500">
                          {grant.employee_code}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {formatDate(grant.leave_start_date)}
                    </td>
                    <td className="max-w-xs whitespace-pre-wrap py-3 pr-4 text-slate-600">
                      {grant.reason}
                    </td>
                    <td className="py-3 pr-4">{grant.granted_by_name}</td>
                    <td className="py-3">{formatDate(grant.expires_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
