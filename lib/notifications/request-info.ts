import "server-only";
import { query } from "@/lib/db/pool";
import type { LeaveInfo, OutOfficeInfo } from "@/lib/notifications/types";

/** Đọc một lần mọi thông tin đơn nghỉ phép mà recipients/templates cần. */
export async function loadLeaveInfo(requestId: string): Promise<LeaveInfo | null> {
  const result = await query<LeaveInfo>(
    `SELECT lr.id, lr.employee_id, u.roles AS employee_roles, u.full_name, u.manager_id,
            lr.status, lr.requires_director_approval,
            (lr.approved_snapshot IS NOT NULL) AS is_revision,
            lr.duration_days::float AS duration_days,
            to_char(lr.start_date, 'YYYY-MM-DD') AS start_date,
            to_char(lr.end_date, 'YYYY-MM-DD') AS end_date,
            lr.start_day_part, lr.end_day_part
       FROM leave_requests lr JOIN users u ON u.id = lr.employee_id
      WHERE lr.id = $1`,
    [requestId],
  );
  return result.rows[0] || null;
}

/** Như loadLeaveInfo, cho đơn ra ngoài / đi muộn / về sớm. */
export async function loadOutOfficeInfo(
  requestId: string,
  actorId: string | null = null,
): Promise<OutOfficeInfo | null> {
  const result = await query<OutOfficeInfo>(
    `SELECT oo.id, oo.employee_id, u.roles AS employee_roles, u.full_name, u.manager_id,
            oo.status, oo.approver_id, oo.request_kind, oo.return_method,
            (oo.actual_departure_at IS NOT NULL) AS has_departed,
            (SELECT full_name FROM users WHERE id = $2) AS actor_name,
            to_char(oo.request_date, 'YYYY-MM-DD') AS request_date,
            to_char(oo.start_time, 'HH24:MI') AS start_time,
            to_char(oo.end_time, 'HH24:MI') AS end_time
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
      WHERE oo.id = $1`,
    [requestId, actorId],
  );
  return result.rows[0] || null;
}
