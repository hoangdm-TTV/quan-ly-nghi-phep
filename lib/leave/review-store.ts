import type { PoolClient } from "pg";
import { hasRole } from "@/lib/auth/roles";
import {
  getSafeUserById,
  hasActiveManagerForDepartment,
} from "@/lib/db/queries/users";
import type { SafeUser } from "@/lib/types/user";
import type { LeaveApprovedSnapshot } from "./approved-snapshot";
import { LEAVE_STATUS, type LeaveStatus } from "./workflow";

export type LeaveUnderReview = {
  employee_id: string;
  status: LeaveStatus;
  requires_director_approval: boolean;
  approved_snapshot: LeaveApprovedSnapshot | null;
  start_date: string;
  end_date: string;
  duration_days: number;
  day_part: string;
  start_day_part: string;
  end_day_part: string;
  contact_phone: string | null;
  reason: string;
};

type LeaveReviewContext = {
  leaveRequest: LeaveUnderReview;
  applicant: SafeUser;
  directorDirectApproval: boolean;
};

/** Khoá đơn (FOR UPDATE, chống hai người xử lý cùng lúc) và đọc dữ liệu để xét thẩm quyền duyệt/từ chối. */
export async function lockLeaveForReview(
  client: PoolClient,
  requestId: string,
  reviewer: SafeUser,
): Promise<LeaveReviewContext | { error: string }> {
  const result = await client.query<LeaveUnderReview>(
    `SELECT employee_id, status, requires_director_approval, approved_snapshot,
            start_date::text AS start_date, end_date::text AS end_date,
            duration_days::float AS duration_days, day_part, start_day_part,
            end_day_part, contact_phone, reason
       FROM leave_requests
      WHERE id = $1
      FOR UPDATE`,
    [requestId],
  );
  const leaveRequest = result.rows[0];
  if (!leaveRequest) return { error: "Không tìm thấy đơn nghỉ phép." };

  const applicant = await getSafeUserById(leaveRequest.employee_id, client);
  if (!applicant) {
    return { error: "Không tìm thấy thông tin nhân viên tạo đơn." };
  }

  const directorDirectApproval =
    hasRole(reviewer, "DIRECTOR") &&
    leaveRequest.status === LEAVE_STATUS.PENDING &&
    !(await hasActiveManagerForDepartment(applicant.department_id, client));

  return { leaveRequest, applicant, directorDirectApproval };
}

export async function recordLeaveApprovalHistory(
  client: PoolClient,
  entry: {
    requestId: string;
    approverId: string;
    action: string;
    comment: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO approval_history (request_type, request_id, approver_id, action, comment)
     VALUES ('LEAVE', $1, $2, $3, $4)`,
    [entry.requestId, entry.approverId, entry.action, entry.comment],
  );
}
