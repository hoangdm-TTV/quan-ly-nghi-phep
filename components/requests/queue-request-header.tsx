import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import EmployeeRequestsLink from "@/components/requests/employee-requests-link";

const AVATAR_CLASS = {
  leave: "bg-emerald-100 text-brand border border-emerald-200",
  "out-office": "bg-blue-100 text-blue-700 border border-blue-200",
};

/** Đầu thẻ đơn trong hàng đợi duyệt: người nộp, các nhãn (`children`) và nút mở đơn. */
export default function QueueRequestHeader({
  kind,
  request,
  linkEmployee,
  children,
}: {
  kind: "leave" | "out-office";
  request: {
    id: string;
    employee_id: string;
    employee_name: string;
    employee_role: string;
    department_name: string | null;
    team_name: string | null;
  };
  /** Tên nhân viên bấm được để mở mọi đơn của người đó. */
  linkEmployee: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b border-slate-100 pb-3 sm:pb-4">
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl ${AVATAR_CLASS[kind]} flex items-center justify-center font-bold text-sm shrink-0`}>
          {request.employee_name.slice(0, 2).toUpperCase()}
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-900">
            <EmployeeRequestsLink
              kind={kind}
              employeeId={request.employee_id}
              name={request.employee_name}
              enabled={linkEmployee}
            />
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            {request.employee_role} •{" "}
            {request.department_name || "Chưa phân bổ"}{" "}
            {request.team_name ? `• ${request.team_name}` : ""}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {children}
        <Link
          href={`/${kind}/${request.id}`}
          className="inline-flex min-h-11 items-center whitespace-nowrap px-3 py-1.5 rounded-lg text-xs mouse:min-h-0 font-bold text-brand bg-emerald-50 hover:bg-brand hover:text-white transition-all"
          title="Xem chi tiết"
        >
          Xem đơn
          <ArrowRight className="w-3.5 h-3.5 ml-1" />
        </Link>
      </div>
    </div>
  );
}
