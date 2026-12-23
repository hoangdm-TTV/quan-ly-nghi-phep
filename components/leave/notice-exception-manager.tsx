"use client";

import { useState, useActionState } from "react";
import {
  grantLeaveNoticeExceptionAction,
  LeaveNoticeExceptionActionState,
} from "@/lib/leave/actions";
import DateInput from "@/components/shared/date-input";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { formatDateVN as formatDate } from "@/lib/date-time";
import { normalizeNameSearch, rankByName } from "@/lib/search/name-search";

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
  reason: string | null;
  granted_by_name: string;
  created_at: Date;
  expires_at: Date;
};

export default function NoticeExceptionManager({
  employees,
  grants,
}: {
  employees: EmployeeOption[];
  grants: ActiveGrant[];
}) {
  const [state, action] = useActionState<
    LeaveNoticeExceptionActionState | null,
    FormData
  >(grantLeaveNoticeExceptionAction, {});
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [employeeError, setEmployeeError] = useState("");
  const normalizedSearch = normalizeNameSearch(employeeSearch);
  const matchingEmployees = normalizedSearch
    ? rankByName(
        employees,
        employeeSearch,
        (employee) => employee.full_name,
        (employee) => employee.employee_code || "",
      )
    : [];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-lg font-black text-slate-900">
          Mở ngoại lệ báo trước
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Cấp quyền một lần cho đúng nhân viên và ngày bắt đầu nghỉ. Quyền tự
          hết hạn vào cuối ngày nghỉ đã chọn; nếu là ngày đã qua (tối đa 60
          ngày trước) thì nhân viên có 3 ngày để nộp đơn bổ sung. Không thay
          đổi bước duyệt đơn.
        </p>

        <form
          action={action}
          onSubmit={(event) => {
            if (!selectedEmployeeId) {
              event.preventDefault();
              setEmployeeError("Hãy chọn một nhân viên trong danh sách gợi ý.");
            }
          }}
          className="mt-5 grid gap-4 sm:grid-cols-2"
        >
          <label className="text-xs font-semibold text-slate-700">
            Nhân viên
            <input type="hidden" name="employeeId" value={selectedEmployeeId} />
            <input
              type="search"
              value={employeeSearch}
              onChange={(event) => {
                setEmployeeSearch(event.target.value);
                setSelectedEmployeeId("");
                setEmployeeError("");
              }}
              autoComplete="off"
              role="combobox"
              aria-expanded={matchingEmployees.length > 0}
              aria-controls="notice-exception-employee-options"
              aria-autocomplete="list"
              disabled={employees.length === 0}
              placeholder="Gõ tên hoặc mã nhân viên..."
              className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            />
            {selectedEmployeeId ? (
              <p className="mt-1 text-xs font-medium text-emerald-700">
                Đã chọn: {employees.find((employee) => employee.id === selectedEmployeeId)?.full_name}
              </p>
            ) : normalizedSearch ? (
              <div
                id="notice-exception-employee-options"
                role="listbox"
                className="mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-sm"
              >
                {matchingEmployees.length > 0 ? (
                  matchingEmployees.map((employee) => (
                    <button
                      key={employee.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      onClick={() => {
                        setSelectedEmployeeId(employee.id);
                        setEmployeeSearch(
                          `${employee.full_name}${employee.employee_code ? ` · ${employee.employee_code}` : ""}`,
                        );
                        setEmployeeError("");
                      }}
                      className="block min-h-11 w-full border-b border-slate-100 px-3 py-2 text-left text-sm last:border-0 hover:bg-emerald-50"
                    >
                      <span className="font-medium text-slate-800">{employee.full_name}</span>
                      {employee.employee_code && (
                        <span className="ml-2 text-xs text-slate-500">{employee.employee_code}</span>
                      )}
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-2 text-sm text-slate-500">Không tìm thấy nhân viên phù hợp.</p>
                )}
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-500">Nhập tên hoặc mã nhân viên để tìm nhanh.</p>
            )}
            {employeeError && (
              <p role="alert" className="mt-1 text-xs text-rose-700">{employeeError}</p>
            )}
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Ngày bắt đầu nghỉ
            <DateInput
              name="leaveStartDate"
              required
              wrapperClassName="mt-1"
              className="block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
            />
          </label>

          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Lý do mở ngoại lệ <span className="font-normal text-slate-500">(không bắt buộc)</span>
            <textarea
              name="reason"
              maxLength={1000}
              rows={3}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              placeholder="Ghi rõ lý do đột xuất cần cấp ngoại lệ..."
            />
          </label>

          <div className="sm:col-span-2">
            <PendingSubmitButton
              disabled={employees.length === 0}
              pendingLabel="Đang mở quyền..."
              className="min-h-11 w-full rounded-lg bg-[#005a3c] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#044e3f] sm:min-h-10 sm:w-auto"
            >
              Mở quyền nộp một đơn
            </PendingSubmitButton>
            {state?.error && (
              <p role="alert" className="mt-2 text-sm text-rose-700">{state.error}</p>
            )}
            {state?.success && (
              <p role="status" className="mt-2 text-sm text-emerald-700">{state.success}</p>
            )}
            {employees.length === 0 && (
              <p className="mt-2 text-sm text-slate-500">
                Không có nhân viên đang hoạt động để cấp ngoại lệ.
              </p>
            )}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-lg font-black text-slate-900">
          Ngoại lệ đang mở ({grants.length})
        </h2>
        {grants.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Hiện không có ngoại lệ nào đang chờ sử dụng.
          </p>
        ) : (
          <>
          <ul className="mt-4 divide-y divide-slate-100 md:hidden">
            {grants.map((grant) => (
              <li key={`m-${grant.id}`} className="py-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">{grant.employee_name}</p>
                    {grant.employee_code && (
                      <p className="text-xs text-slate-500">{grant.employee_code}</p>
                    )}
                  </div>
                  <div className="shrink-0 text-right text-xs">
                    <p className="whitespace-nowrap font-semibold text-slate-700">
                      Nghỉ {formatDate(grant.leave_start_date)}
                    </p>
                    <p className="whitespace-nowrap text-slate-500">
                      Hết hạn {formatDate(grant.expires_at)}
                    </p>
                  </div>
                </div>
                {grant.reason && (
                  <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap text-xs text-slate-600">
                    {grant.reason}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-400">Người mở: {grant.granted_by_name}</p>
              </li>
            ))}
          </ul>
          <div className="mt-4 hidden overflow-x-auto md:block">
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
                      {grant.reason || "—"}
                    </td>
                    <td className="py-3 pr-4">{grant.granted_by_name}</td>
                    <td className="py-3">{formatDate(grant.expires_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </div>
  );
}
