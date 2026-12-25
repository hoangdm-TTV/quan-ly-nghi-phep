import type { LeaveInfo, OutOfficeInfo } from "@/lib/notifications/types";

export function makeLeave(extra: Partial<LeaveInfo> = {}): LeaveInfo {
  return {
    id: "don-1",
    employee_id: "nv",
    employee_roles: ["STAFF"],
    full_name: "Nguyễn Văn A",
    manager_id: "ql",
    status: "PENDING",
    requires_director_approval: false,
    is_revision: false,
    duration_days: 1.5,
    start_date: "2026-12-01",
    end_date: "2026-12-02",
    start_day_part: "AFTERNOON",
    end_day_part: "AFTERNOON",
    ...extra,
  };
}

export function makeOutOffice(extra: Partial<OutOfficeInfo> = {}): OutOfficeInfo {
  return {
    id: "don-2",
    employee_id: "nv",
    employee_roles: ["STAFF"],
    full_name: "Nguyễn Văn A",
    manager_id: "ql",
    approver_id: null,
    actor_name: null,
    status: "PENDING",
    request_kind: "OUTING",
    request_date: "2026-12-01",
    start_time: "09:00",
    end_time: "11:30",
    has_departed: false,
    return_method: null,
    ...extra,
  };
}
