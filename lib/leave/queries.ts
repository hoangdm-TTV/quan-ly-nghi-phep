import { cache } from "react";
import { query } from "@/lib/db/pool";
import { pushRowLimit, type RowLimit } from "@/lib/db/row-limit";
import { SafeUser, UserRole } from "@/lib/types/user";
import { canSubmitPersonalRequests } from "@/lib/auth/roles";
import { hasRole } from "@/lib/auth/roles";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import { LeaveStatus, ApprovalAction } from "./workflow";

export interface LeaveRequestDetail {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_email: string;
  employee_role: string;
  department_id: string | null;
  department_name: string | null;
  team_id: string | null;
  team_name: string | null;
  start_date: string;
  end_date: string;
  duration_days: number;
  requires_director_approval: boolean;
  start_day_part: "MORNING" | "AFTERNOON";
  end_day_part: "MORNING" | "AFTERNOON";
  contact_phone: string | null;
  reason: string | null;
  status: LeaveStatus;
  document_url: string | null;
  approver_id: string | null;
  approver_name: string | null;
  rejection_reason: string | null;
  /** Đơn đã hoàn tất đang được cập nhật và chờ duyệt lại. */
  is_revision: boolean;
  /** Vai trò hệ thống thật của người nộp (employee_role là chức danh hiển thị). */
  applicant_role: UserRole;
  /** Mọi vai trò của người nộp: dùng khi xét quyền (applicant_role chỉ để hiển thị). */
  applicant_roles: UserRole[];
  applicant_manager_id: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ApprovalHistoryRecord {
  id: string;
  request_id: string;
  approver_id: string;
  approver_name: string;
  approver_role: string;
  action: ApprovalAction;
  comment: string | null;
  created_at: Date;
}

/** Điều kiện của danh sách đơn cá nhân, dùng chung cho đọc và đếm. */
function visibleLeaveWhere(
  user: SafeUser,
  statusFilter?: string,
  dateRange?: { fromDate?: string; toDate?: string },
) {
  const params: unknown[] = [user.id];
  const conditions = ["lr.employee_id = $1"];
  if (statusFilter && statusFilter !== "ALL") {
    conditions.push(`lr.status = $${params.push(statusFilter)}`);
  }
  // Lọc ngày ngay trong SQL (xuất Excel) thay vì tải hết rồi lọc trong JS.
  if (dateRange?.fromDate) {
    conditions.push(`lr.start_date >= $${params.push(dateRange.fromDate)}::date`);
  }
  if (dateRange?.toDate) {
    conditions.push(`lr.start_date <= $${params.push(dateRange.toDate)}::date`);
  }
  return { whereSql: conditions.join(" AND "), params };
}

/** Tổng số đơn cá nhân khớp bộ lọc của `getVisibleLeaveRequests` (để phân trang). */
export async function countVisibleLeaveRequests(user: SafeUser, statusFilter?: string): Promise<number> {
  if (!canSubmitPersonalRequests(user)) return 0;
  const { whereSql, params } = visibleLeaveWhere(user, statusFilter);
  const result = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM leave_requests lr WHERE ${whereSql}`,
    params,
  );
  return result.rows[0].total;
}

/**
 * Danh sách đơn nghỉ phép của chính người dùng đang đăng nhập.
 */
export async function getVisibleLeaveRequests(
  user: SafeUser,
  statusFilter?: string,
  rowLimit?: RowLimit,
  dateRange?: { fromDate?: string; toDate?: string },
): Promise<LeaveRequestDetail[]> {
  if (!canSubmitPersonalRequests(user)) return [];
  const { whereSql, params } = visibleLeaveWhere(user, statusFilter, dateRange);
  const sql = `
    SELECT 
      lr.id,
      lr.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      u.department_id,
      d.name AS department_name,
      u.team_id,
      t.name AS team_name,
      TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
      lr.duration_days::float AS duration_days,
      lr.requires_director_approval,
      lr.start_day_part,
      lr.end_day_part,
      lr.contact_phone,
      lr.reason,
      lr.status,
      lr.document_url,
      lr.approver_id,
      app.full_name AS approver_name,
      lr.rejection_reason,
      (lr.approved_snapshot IS NOT NULL) AS is_revision,
      u.role AS applicant_role,
      u.roles AS applicant_roles,
      u.manager_id AS applicant_manager_id,
      lr.created_at,
      lr.updated_at
    FROM leave_requests lr
    JOIN users u ON lr.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON lr.approver_id = app.id
    WHERE ${whereSql}
    ORDER BY lr.created_at DESC, lr.id
    ${pushRowLimit(params, rowLimit)}
  `;

  const res = await query<LeaveRequestDetail>(sql, params);
  return res.rows;
}

/**
 * Lấy chi tiết một đơn nghỉ phép theo ID
 */
export async function getLeaveRequestById(
  id: string,
): Promise<LeaveRequestDetail | null> {
  const sql = `
    SELECT 
      lr.id,
      lr.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      u.department_id,
      d.name AS department_name,
      u.team_id,
      t.name AS team_name,
      TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
      lr.duration_days::float AS duration_days,
      lr.requires_director_approval,
      lr.start_day_part,
      lr.end_day_part,
      lr.contact_phone,
      lr.reason,
      lr.status,
      lr.document_url,
      lr.approver_id,
      app.full_name AS approver_name,
      lr.rejection_reason,
      (lr.approved_snapshot IS NOT NULL) AS is_revision,
      u.role AS applicant_role,
      u.roles AS applicant_roles,
      u.manager_id AS applicant_manager_id,
      lr.created_at,
      lr.updated_at
    FROM leave_requests lr
    JOIN users u ON lr.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON lr.approver_id = app.id
    WHERE lr.id = $1
    LIMIT 1
  `;
  const res = await query<LeaveRequestDetail>(sql, [id]);
  return res.rows[0] || null;
}

/**
 * Lấy lịch sử phê duyệt của một đơn nghỉ phép
 */
export async function getLeaveApprovalHistory(
  requestId: string,
): Promise<ApprovalHistoryRecord[]> {
  const sql = `
    SELECT 
      ah.id,
      ah.request_id,
      ah.approver_id,
      u.full_name AS approver_name,
      u.role AS approver_role,
      ah.action,
      ah.comment,
      ah.created_at
    FROM approval_history ah
    JOIN users u ON ah.approver_id = u.id
    WHERE ah.request_id = $1 AND ah.request_type = 'LEAVE'
    ORDER BY ah.created_at ASC
  `;
  const res = await query<ApprovalHistoryRecord>(sql, [requestId]);
  return res.rows;
}

export interface LeaveDocumentMetadata {
  document_mime_type: string;
  document_file_name: string;
  document_uploaded_at: Date;
}

export async function getLeaveDocumentMetadataById(
  id: string,
): Promise<LeaveDocumentMetadata | null> {
  const result = await query<LeaveDocumentMetadata>(
    `SELECT document_mime_type, document_file_name, document_uploaded_at
       FROM leave_requests
      WHERE id = $1 AND document_data IS NOT NULL
      LIMIT 1`,
    [id],
  );
  return result.rows[0] || null;
}

/** Điều kiện hàng đợi theo cấp duyệt; chỉ dùng với MANAGER/DIRECTOR. */
function getLeaveApprovalQueueWhere(approver: SafeUser): string | null {
  if (hasRole(approver, "ADMIN")) {
    return `lr.status IN ('PENDING', 'APPROVED_BY_LEAD')`;
  }
  const scopes: string[] = [];
  if (hasRole(approver, "MANAGER")) {
    scopes.push(`(lr.status = 'PENDING' AND u.manager_id = $1)`);
  }
  if (hasRole(approver, "DIRECTOR")) {
    scopes.push(`(
      (lr.status = 'PENDING' AND lr.requires_director_approval AND NOT ('DIRECTOR' = ANY(u.roles)))
      OR (lr.status = 'PENDING' AND u.manager_id = $1
        AND (u.roles && ARRAY['MANAGER', 'DIRECTOR']::character varying(20)[] OR NOT EXISTS (
          SELECT 1 FROM users m
           WHERE m.department_id = u.department_id
             AND 'MANAGER' = ANY(m.roles)
             AND m.is_active = TRUE
        )))
      OR (lr.status = 'APPROVED_BY_LEAD' AND lr.requires_director_approval)
    )`);
  }
  return scopes.length ? `(${scopes.join(" OR ")})` : null;
}

/** FROM + WHERE của hàng đợi nghỉ phép ($1 = người duyệt), dùng chung cho mọi số đếm; null khi không có quyền. */
export function pendingLeaveQueueSql(approver: SafeUser): string | null {
  const whereClause = getLeaveApprovalQueueWhere(approver);
  return whereClause && `FROM leave_requests lr JOIN users u ON u.id=lr.employee_id
      WHERE lr.employee_id <> $1 AND ${whereClause}`;
}

/**
 * Lấy danh sách các đơn nghỉ phép đang chờ người dùng hiện tại phê duyệt
 */
export async function getPendingLeaveRequestsForApprover(
  approver: SafeUser,
  pagination?: { limit: number; offset: number },
  employeeId?: string,
): Promise<LeaveRequestDetail[]> {
  const whereClause = getLeaveApprovalQueueWhere(approver);
  if (!whereClause) return [];

  const params: unknown[] = [approver.id];

  const sql = `
    SELECT 
      lr.id,
      lr.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      u.department_id,
      d.name AS department_name,
      u.team_id,
      t.name AS team_name,
      TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
      lr.duration_days::float AS duration_days,
      lr.requires_director_approval,
      lr.start_day_part,
      lr.end_day_part,
      lr.contact_phone,
      lr.reason,
      lr.status,
      lr.document_url,
      lr.approver_id,
      app.full_name AS approver_name,
      lr.rejection_reason,
      (lr.approved_snapshot IS NOT NULL) AS is_revision,
      u.role AS applicant_role,
      u.roles AS applicant_roles,
      u.manager_id AS applicant_manager_id,
      lr.created_at,
      lr.updated_at
    FROM leave_requests lr
    JOIN users u ON lr.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON lr.approver_id = app.id
    WHERE lr.employee_id != $1
      AND ${whereClause}
      ${employeeId ? `AND lr.employee_id = $${params.push(employeeId)}::uuid` : ""}
    ORDER BY lr.created_at ASC
    ${pagination ? `LIMIT $${params.length + 1} OFFSET $${params.length + 2}` : ""}
  `;

  if (pagination)
    params.push(
      Math.min(100, pagination.limit) + 1,
      Math.max(0, pagination.offset),
    );

  const res = await query<LeaveRequestDetail>(sql, params);
  return res.rows;
}

/**
 * Tổng hợp hàng đợi duyệt nghỉ phép. Bọc `cache()` để layout (badge) và trang
 * dùng chung một query trong cùng một lần render.
 */
export const getPendingLeaveApprovalSummary = cache(async function getPendingLeaveApprovalSummary(
  approver: SafeUser,
): Promise<{ total: number; firstLevel: number; finalLevel: number }> {
  const queueSql = pendingLeaveQueueSql(approver);
  if (!queueSql) return { total: 0, firstLevel: 0, finalLevel: 0 };

  const result = await query<{
    total: number;
    first_level: number;
    final_level: number;
  }>(
    `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE lr.status='PENDING')::int AS first_level,
            COUNT(*) FILTER (WHERE lr.status='APPROVED_BY_LEAD')::int AS final_level
       ${queueSql}`,
    [approver.id],
  );
  const row = result.rows[0];
  return {
    total: Number(row?.total || 0),
    firstLevel: Number(row?.first_level || 0),
    finalLevel: Number(row?.final_level || 0),
  };
});

/** Đếm nhanh hàng đợi nghỉ phép để hiển thị badge (dùng chung kết quả với summary). */
export async function getPendingLeaveApprovalCount(
  approver: SafeUser,
): Promise<number> {
  return (await getPendingLeaveApprovalSummary(approver)).total;
}

export interface ScopedLeaveFilter {
  status?: string;
  requestId?: string;
  durationOverTwoDays?: boolean;
  employeeId?: string;
  departmentId?: string;
  teamId?: string;
  fromDate?: string;
  toDate?: string;
}

/** Điều kiện của danh sách đơn theo phạm vi quyền, dùng chung cho đọc và đếm. */
function scopedLeaveWhere(user: SafeUser, filter: ScopedLeaveFilter) {
  const scope = buildReportDataScope(user, "u");
  const params: unknown[] = [...scope.params];
  const conditions: string[] = [scope.whereSql];

  if (filter.status && filter.status !== "ALL") {
    if (filter.status === "PENDING_GROUP") {
      conditions.push(`lr.status IN ('PENDING', 'APPROVED_BY_LEAD')`);
    } else if (filter.status === "APPROVED_GROUP") {
      conditions.push(`lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')`);
    } else {
      params.push(filter.status);
      conditions.push(`lr.status = $${params.length}`);
    }
  }
  if (filter.durationOverTwoDays) {
    conditions.push(`lr.duration_days > 2`);
    if (!filter.status || filter.status === "ALL") {
      conditions.push(`lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')`);
    }
  }
  if (filter.requestId) {
    params.push(filter.requestId);
    conditions.push(`lr.id = $${params.length}`);
  }
  if (filter.employeeId) {
    params.push(filter.employeeId);
    conditions.push(`lr.employee_id = $${params.length}`);
  }
  if (filter.departmentId === "none") {
    conditions.push(`u.department_id IS NULL`);
  } else if (filter.departmentId) {
    params.push(filter.departmentId);
    conditions.push(`u.department_id = $${params.length}`);
  }
  if (filter.teamId) {
    params.push(filter.teamId);
    conditions.push(`u.team_id = $${params.length}`);
  }
  if (filter.fromDate) {
    params.push(filter.fromDate);
    conditions.push(`lr.end_date >= $${params.length}`);
  }
  if (filter.toDate) {
    params.push(filter.toDate);
    conditions.push(`lr.start_date <= $${params.length}`);
  }
  return { whereSql: conditions.join(" AND "), params };
}

/** Tổng số đơn khớp bộ lọc của `getScopedLeaveRequests` (để phân trang). */
export async function countScopedLeaveRequests(
  user: SafeUser,
  filter: ScopedLeaveFilter = {},
): Promise<number> {
  const { whereSql, params } = scopedLeaveWhere(user, filter);
  const result = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
       FROM leave_requests lr JOIN users u ON u.id = lr.employee_id
      WHERE ${whereSql}`,
    params,
  );
  return result.rows[0].total;
}

/**
 * Lấy đơn nghỉ phép theo phạm vi quyền của người dùng (cá nhân / phòng / team / toàn công ty).
 * Hỗ trợ lọc theo trạng thái, nhân viên cụ thể, và khoảng ngày nghỉ.
 */
export async function getScopedLeaveRequests(
  user: SafeUser,
  filter: ScopedLeaveFilter = {},
  rowLimit?: RowLimit,
): Promise<LeaveRequestDetail[]> {
  const { whereSql, params } = scopedLeaveWhere(user, filter);
  const sql = `
    SELECT 
      lr.id,
      lr.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      u.department_id,
      d.name AS department_name,
      u.team_id,
      t.name AS team_name,
      TO_CHAR(lr.start_date, 'YYYY-MM-DD') AS start_date,
      TO_CHAR(lr.end_date, 'YYYY-MM-DD') AS end_date,
      lr.duration_days::float AS duration_days,
      lr.requires_director_approval,
      lr.start_day_part,
      lr.end_day_part,
      lr.contact_phone,
      lr.reason,
      lr.status,
      lr.document_url,
      lr.approver_id,
      app.full_name AS approver_name,
      lr.rejection_reason,
      (lr.approved_snapshot IS NOT NULL) AS is_revision,
      u.role AS applicant_role,
      u.roles AS applicant_roles,
      u.manager_id AS applicant_manager_id,
      lr.created_at,
      lr.updated_at
    FROM leave_requests lr
    JOIN users u ON lr.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON lr.approver_id = app.id
    WHERE ${whereSql}
    ORDER BY lr.start_date DESC, lr.created_at DESC, lr.id
    ${pushRowLimit(params, rowLimit)}
  `;

  const res = await query<LeaveRequestDetail>(sql, params);
  return res.rows;
}

/** Số điện thoại trong đơn nghỉ phép gần nhất của nhân viên; "" nếu chưa có. */
export async function getLastContactPhone(employeeId: string): Promise<string> {
  const result = await query<{ contact_phone: string }>(
    `SELECT contact_phone FROM leave_requests
      WHERE employee_id = $1 AND contact_phone <> ''
      ORDER BY created_at DESC
      LIMIT 1`,
    [employeeId],
  );
  return result.rows[0]?.contact_phone ?? "";
}
