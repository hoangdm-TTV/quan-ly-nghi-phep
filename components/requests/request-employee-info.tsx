import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import type { SafeUser } from "@/lib/types/user";

/** Khối "Thông tin nhân sự" ở trang chi tiết đơn nghỉ phép và đơn ra ngoài. */
export default function RequestEmployeeInfo({
  kind,
  request,
  viewer,
}: {
  kind: "leave" | "out-office";
  request: {
    employee_id: string;
    employee_name: string;
    employee_role: string;
    department_name: string | null;
    team_name: string | null;
  };
  viewer: SafeUser;
}) {
  return (
    <div className="space-y-3">
      <h3 className="font-semibold text-slate-800 uppercase tracking-wider text-[11px]">
        Thông tin nhân sự
      </h3>
      <div className="bg-slate-50 p-4 rounded-lg space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Họ và tên:</span>
          <EmployeeRequestsLink
            kind={kind}
            employeeId={request.employee_id}
            name={request.employee_name}
            enabled={canViewRequestScope(viewer) && request.employee_id !== viewer.id}
            className="font-semibold text-slate-900"
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Chức vụ:</span>
          <span className="font-medium text-slate-700">
            {request.employee_role}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Phòng ban:</span>
          <span className="text-slate-700">
            {request.department_name || "Chưa phân bổ"}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Nhóm (Team):</span>
          <span className="text-slate-700">
            {request.team_name || "Chưa phân bổ"}
          </span>
        </div>
      </div>
    </div>
  );
}
