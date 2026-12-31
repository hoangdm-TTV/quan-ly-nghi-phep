import { cache } from "react";
import { query } from "@/lib/db/pool";
import { pushRowLimit, type RowLimit } from "@/lib/db/row-limit";
import { SafeUser, UserRole } from "@/lib/types/user";
import {
  canApproveOutOfficeRequests,
  canConfirmOutOfficeReturns,
  canConfirmOutOfficeDepartures,
  canSubmitPersonalRequests,
} from "@/lib/auth/roles";
import { getLedTeamIds, hasRole } from "@/lib/auth/roles";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import { canAccessUserData } from "@/lib/auth/permissions";
import { OutOfficeStatus, OutOfficeReasonType, OutOfficeRequestKind } from "./workflow";
import {
  IS_LATE_RETURN_SQL,
  OUT_OFFICE_TIME_COLUMNS_SQL,
  OVERTIME_MINUTES_SQL,
  RETURN_DELTA_SQL,
} from "./time-deviation";

export interface OutOfficeDetail {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_email: string;
  employee_role: string;
  department_name: string | null;
  team_name: string | null;
  request_date: string;
  start_time: string;
  end_time: string;
  estimated_hours: number;
  request_kind: OutOfficeRequestKind;
  reason_type: OutOfficeReasonType;
  reason: string | null;
  status: OutOfficeStatus;
  approver_id: string | null;
  approver_name: string | null;
  rejection_reason: string | null;
  /** Chỉ có ở danh sách theo phạm vi: vai trò hệ thống và quản lý trực tiếp của người nộp. */
  applicant_roles?: UserRole[];
  applicant_manager_id?: string | null;
  applicant_team_id?: string | null;
  created_at: Date;
  updated_at: Date;
  actual_return_at?: string | null;
  return_document_file_name?: string | null;
  /** Lệch giờ về so với end_time (phút): > 0 trễ, < 0 sớm. */
  return_delta_minutes?: number | null;
  /** Lệch giờ ra so với start_time (phút): > 0 trễ, < 0 sớm. */
  departure_delta_minutes?: number | null;
  /** Thời gian thực tế Kế toán chốt = giờ xác nhận về − giờ xác nhận ra (phút). */
  actual_duration_minutes?: number | null;
  /** Giờ về dùng để tính (giờ chụp EXIF hợp lệ hoặc giờ xác nhận), giờ VN. */
  effective_return_at?: string | null;
  /** Về trễ có tính vào thống kê (sau giờ đăng ký, không muộn hơn 18:00). */
  return_counted_late?: boolean | null;
  /** Phút tăng ca sau 18:00 (đã giới hạn theo mức tối đa của nhân viên). */
  overtime_minutes?: number | null;
  overtime_cap_minutes?: number | null;
  /** Đơn tải ảnh thiếu giờ chụp hợp lệ hoặc lệch giờ tải > 30 phút. */
  return_time_warning?: boolean | null;
  actual_departure_at?: string | null;
  departure_confirmer_name?: string | null;
  /** Chỉ có ở chi tiết đơn: cách xác nhận về (ACCOUNTANT | PHOTO). */
  return_method?: "ACCOUNTANT" | "PHOTO" | null;
  has_return_photo?: boolean;
  /** Giờ chụp ảnh Timemark (giờ VN): từ EXIF, hoặc giờ in trên ảnh khi mất EXIF. */
  return_photo_taken_at?: string | null;
  /** Nguồn giờ chụp: EXIF | WATERMARK (chữ giờ in trên ảnh). */
  return_photo_time_source?: "EXIF" | "WATERMARK" | null;
  /** Lúc tải ảnh lên − lúc chụp (phút). */
  return_photo_gap_minutes?: number | null;
  return_photo_before_departure?: boolean | null;
}

export interface OutOfficeApprovalRecord {
  id: string;
  request_id: string;
  approver_id: string;
  approver_name: string;
  approver_role: string;
  action:
    | "APPROVED_LEAD"
    | "APPROVED_DIRECTOR"
    | "APPROVED_ADMIN"
    | "REJECTED"
    | "RETURN_CONFIRMED"
    | "RETURN_PHOTO"
    | "DEPARTURE_CONFIRMED";
  comment: string | null;
  created_at: Date;
}

/** Điều kiện của danh sách đơn cá nhân, dùng chung cho đọc và đếm. */
function visibleOutOfficeWhere(
  user: SafeUser,
  statusFilter?: string,
  dateRange?: { fromDate?: string; toDate?: string },
) {
  const params: unknown[] = [user.id];
  const conditions = ["oo.employee_id = $1"];
  if (statusFilter && statusFilter !== "ALL") {
    conditions.push(`oo.status = $${params.push(statusFilter)}`);
  }
  // Lọc ngày ngay trong SQL (xuất Excel) thay vì tải hết rồi lọc trong JS.
  if (dateRange?.fromDate) {
    conditions.push(`oo.request_date >= $${params.push(dateRange.fromDate)}::date`);
  }
  if (dateRange?.toDate) {
    conditions.push(`oo.request_date <= $${params.push(dateRange.toDate)}::date`);
  }
  return { whereSql: conditions.join(" AND "), params };
}

/** Tổng số đơn cá nhân khớp bộ lọc của `getVisibleOutOfficeRequests` (để phân trang). */
export async function countVisibleOutOfficeRequests(user: SafeUser, statusFilter?: string): Promise<number> {
  if (!canSubmitPersonalRequests(user)) return 0;
  const { whereSql, params } = visibleOutOfficeWhere(user, statusFilter);
  const result = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM out_office_requests oo WHERE ${whereSql}`,
    params,
  );
  return result.rows[0].total;
}

/**
 * Danh sách đơn ra ngoài của chính người dùng đang đăng nhập.
 */
export async function getVisibleOutOfficeRequests(
  user: SafeUser,
  statusFilter?: string,
  rowLimit?: RowLimit,
  dateRange?: { fromDate?: string; toDate?: string },
): Promise<OutOfficeDetail[]> {
  if (!canSubmitPersonalRequests(user)) return [];
  const { whereSql, params } = visibleOutOfficeWhere(user, statusFilter, dateRange);
  const sql = `
    SELECT 
      oo.id,
      oo.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      d.name AS department_name,
      t.name AS team_name,
      TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
      TO_CHAR(oo.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(oo.end_time, 'HH24:MI') AS end_time,
      oo.estimated_hours::float AS estimated_hours,
      oo.request_kind,
      oo.reason_type,
      oo.reason,
      oo.status,
      oo.approver_id,
      app.full_name AS approver_name,
      oo.rejection_reason,
      oo.created_at,
      oo.updated_at,
      oo.return_document_file_name,
      TO_CHAR(oo.actual_return_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_return_at,
      TO_CHAR(oo.actual_departure_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_departure_at,
      ${OUT_OFFICE_TIME_COLUMNS_SQL}
    FROM out_office_requests oo
    JOIN users u ON oo.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON oo.approver_id = app.id
    WHERE ${whereSql}
    ORDER BY oo.created_at DESC, oo.id
    ${pushRowLimit(params, rowLimit)}
  `;

  const res = await query<OutOfficeDetail>(sql, params);
  return res.rows;
}

/**
 * Lấy chi tiết đơn ra ngoài theo ID
 */
export async function getOutOfficeRequestById(
  id: string,
): Promise<OutOfficeDetail | null> {
  const sql = `
    SELECT 
      oo.id,
      oo.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      d.name AS department_name,
      t.name AS team_name,
      TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
      TO_CHAR(oo.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(oo.end_time, 'HH24:MI') AS end_time,
      oo.estimated_hours::float AS estimated_hours,
      oo.request_kind,
      oo.reason_type,
      oo.reason,
      oo.status,
      oo.approver_id,
      app.full_name AS approver_name,
      oo.rejection_reason,
      oo.created_at,
      oo.updated_at,
      oo.return_document_file_name,
      TO_CHAR(oo.actual_return_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_return_at,
      TO_CHAR(oo.actual_departure_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_departure_at,
      ${OUT_OFFICE_TIME_COLUMNS_SQL},
      dep.full_name AS departure_confirmer_name,
      oo.return_method,
      (oo.return_photo_data IS NOT NULL) AS has_return_photo,
      TO_CHAR(oo.return_photo_taken_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS return_photo_taken_at,
      oo.return_photo_time_source,
      ROUND(EXTRACT(EPOCH FROM (oo.actual_return_at - oo.return_photo_taken_at)) / 60)::int AS return_photo_gap_minutes,
      (oo.return_photo_taken_at < oo.actual_departure_at) AS return_photo_before_departure
    FROM out_office_requests oo
    JOIN users u ON oo.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON oo.approver_id = app.id
    LEFT JOIN users dep ON oo.departure_confirmed_by = dep.id
    WHERE oo.id = $1
    LIMIT 1
  `;
  const res = await query<OutOfficeDetail>(sql, [id]);
  return res.rows[0] || null;
}

/**
 * Lấy lịch sử phê duyệt của đơn ra ngoài
 */
export async function getOutOfficeApprovalHistory(
  requestId: string,
): Promise<OutOfficeApprovalRecord[]> {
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
    WHERE ah.request_id = $1 AND ah.request_type = 'OUT_OFFICE'
    ORDER BY ah.created_at ASC
  `;
  const res = await query<OutOfficeApprovalRecord>(sql, [requestId]);
  return res.rows;
}

/** Điều kiện SQL "đơn thuộc quyền duyệt của người này"; cùng quy tắc với getOutOfficeAuthority. */
function getOutOfficeApprovalScope(approver: SafeUser): {
  scope: string;
  params: Array<string | string[]>;
} {
  const params: Array<string | string[]> = [approver.id];
  if (hasRole(approver, "ADMIN")) return { scope: "TRUE", params };
  const scopes = ["u.manager_id = $1"];
  if (hasRole(approver, "DIRECTOR")) scopes.push("NOT ('DIRECTOR' = ANY(u.roles))");
  const ledTeamIds = getLedTeamIds(approver);
  if (ledTeamIds.length) {
    params.push(ledTeamIds);
    scopes.push(`u.team_id = ANY($${params.length}::uuid[])`);
  }
  return { scope: `(${scopes.join(" OR ")})`, params };
}

/**
 * FROM + WHERE của ba hàng đợi ra ngoài ($1 = người xem), null khi không có quyền. Số đếm ở từng trang
 * và lượt hỏi nền (lib/dashboard/updates.ts) cùng lấy từ đây nên không lệch nhau.
 */
export function pendingOutOfficeQueuesSql(user: SafeUser) {
  const { scope, params } = getOutOfficeApprovalScope(user);
  return {
    params,
    approvals: canApproveOutOfficeRequests(user)
      ? `FROM out_office_requests oo JOIN users u ON u.id=oo.employee_id
      WHERE oo.employee_id <> $1 AND oo.status='PENDING' AND ${scope}`
      : null,
    departures: canConfirmOutOfficeDepartures(user)
      ? `FROM out_office_requests
      WHERE status = 'APPROVED' AND request_kind IN ('OUTING', 'EARLY_DEPARTURE') AND actual_departure_at IS NULL AND employee_id <> $1`
      : null,
    returns: canConfirmOutOfficeReturns(user)
      ? `FROM out_office_requests
      WHERE status = 'APPROVED' AND request_kind = 'OUTING' AND actual_departure_at IS NOT NULL AND employee_id <> $1`
      : null,
  };
}

/**
 * Lấy hàng đợi đơn ra ngoài theo cấp duyệt trực tiếp.
 */
export async function getPendingOutOfficeRequestsForApprover(
  approver: SafeUser,
  pagination?: { limit: number; offset: number },
  employeeId?: string,
): Promise<OutOfficeDetail[]> {
  if (!canApproveOutOfficeRequests(approver)) return [];
  const { scope: pendingScope, params: scopeParams } = getOutOfficeApprovalScope(approver);
  const params: unknown[] = [...scopeParams];

  const sql = `
    SELECT 
      oo.id,
      oo.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      d.name AS department_name,
      t.name AS team_name,
      TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
      TO_CHAR(oo.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(oo.end_time, 'HH24:MI') AS end_time,
      oo.estimated_hours::float AS estimated_hours,
      oo.request_kind,
      oo.reason_type,
      oo.reason,
      oo.status,
      oo.approver_id,
      app.full_name AS approver_name,
      oo.rejection_reason,
      oo.created_at,
      oo.updated_at
    FROM out_office_requests oo
    JOIN users u ON oo.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON oo.approver_id = app.id
    WHERE oo.employee_id != $1
    AND oo.status = 'PENDING'
    AND ${pendingScope}
    ${employeeId ? `AND oo.employee_id = $${params.push(employeeId)}::uuid` : ""}
    ORDER BY
    oo.request_date ASC,
      oo.start_time ASC
      ${pagination ? `LIMIT $${params.length + 1} OFFSET $${params.length + 2}` : ""}
  `;

  if (pagination)
    params.push(
      Math.min(100, pagination.limit) + 1,
      Math.max(0, pagination.offset),
    );

  const res = await query<OutOfficeDetail>(sql, params);
  return res.rows;
}

/**
 * Tổng hợp hàng đợi duyệt ra ngoài. Bọc `cache()` để layout (badge) và trang
 * dùng chung một query trong cùng một lần render.
 */
export const getPendingOutOfficeApprovalSummary = cache(async function getPendingOutOfficeApprovalSummary(
  approver: SafeUser,
): Promise<{ total: number }> {
  const { approvals, params } = pendingOutOfficeQueuesSql(approver);
  if (!approvals) return { total: 0 };
  const result = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total ${approvals}`,
    params,
  );
  const row = result.rows[0];
  return {
    total: Number(row?.total || 0),
  };
});

/** Đếm nhanh hàng đợi ra ngoài để hiển thị badge (dùng chung kết quả với summary). */
export async function getPendingOutOfficeApprovalCount(
  approver: SafeUser,
): Promise<number> {
  return (await getPendingOutOfficeApprovalSummary(approver)).total;
}

/** Hàng đợi các đơn được duyệt, chưa có thời điểm ra, dành cho Bảo vệ. */
export async function getPendingOutOfficeDepartureConfirmations(
  user: SafeUser,
  pagination?: { limit: number; offset: number },
): Promise<OutOfficeDetail[]> {
  if (!canConfirmOutOfficeDepartures(user)) return [];
  const params: unknown[] = [user.id];
  const limitClause = pagination
    ? `LIMIT $${params.push(Math.min(100, pagination.limit) + 1)} OFFSET $${params.push(Math.max(0, pagination.offset))}`
    : "";
  const result = await query<OutOfficeDetail>(
    `SELECT oo.id, oo.employee_id, u.full_name AS employee_name, u.email AS employee_email,
            COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
            d.name AS department_name, t.name AS team_name,
            TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
            TO_CHAR(oo.start_time, 'HH24:MI') AS start_time, TO_CHAR(oo.end_time, 'HH24:MI') AS end_time,
            oo.estimated_hours::float AS estimated_hours, oo.request_kind, oo.reason_type, oo.reason, oo.status,
            oo.approver_id, app.full_name AS approver_name, oo.rejection_reason, oo.created_at, oo.updated_at
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
       LEFT JOIN departments d ON u.department_id = d.id LEFT JOIN teams t ON u.team_id = t.id
       LEFT JOIN users app ON app.id = oo.approver_id
      WHERE oo.status = 'APPROVED' AND oo.request_kind IN ('OUTING', 'EARLY_DEPARTURE')
        AND oo.actual_departure_at IS NULL AND oo.employee_id <> $1
      ORDER BY oo.request_date ASC, oo.start_time ASC
      ${limitClause}`,
    params,
  );
  return result.rows;
}

export const getPendingOutOfficeDepartureConfirmationCount = cache(async function getPendingOutOfficeDepartureConfirmationCount(user: SafeUser): Promise<number> {
  const { departures } = pendingOutOfficeQueuesSql(user);
  if (!departures) return 0;
  const result = await query<{ count: number }>(`SELECT COUNT(*)::int AS count ${departures}`, [user.id]);
  return Number(result.rows[0]?.count || 0);
});

/** Hàng đợi toàn công ty các đơn đã duyệt, chờ xác nhận nhân viên đã về. */
export async function getPendingOutOfficeReturnConfirmations(
  user: SafeUser,
  pagination?: { limit: number; offset: number },
): Promise<OutOfficeDetail[]> {
  if (!canConfirmOutOfficeReturns(user)) return [];
  const params: unknown[] = [user.id];
  const limitClause = pagination
    ? `LIMIT $${params.push(Math.min(100, pagination.limit) + 1)} OFFSET $${params.push(Math.max(0, pagination.offset))}`
    : "";
  const sql = `
    SELECT
      oo.id,
      oo.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      d.name AS department_name,
      t.name AS team_name,
      TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
      TO_CHAR(oo.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(oo.end_time, 'HH24:MI') AS end_time,
      oo.estimated_hours::float AS estimated_hours,
      oo.request_kind,
      oo.reason_type,
      oo.reason,
      oo.status,
      oo.approver_id,
      app.full_name AS approver_name,
      oo.rejection_reason,
      oo.created_at,
      oo.updated_at,
      oo.return_document_file_name,
      TO_CHAR(oo.actual_return_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_return_at
    FROM out_office_requests oo
    JOIN users u ON oo.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON oo.approver_id = app.id
      WHERE oo.status = 'APPROVED'
      AND oo.request_kind = 'OUTING'
      AND oo.actual_departure_at IS NOT NULL
      AND oo.employee_id <> $1
    ORDER BY oo.request_date ASC, oo.start_time ASC
    ${limitClause}
  `;
  const result = await query<OutOfficeDetail>(sql, params);
  return result.rows;
}

export const getPendingOutOfficeReturnConfirmationCount = cache(async function getPendingOutOfficeReturnConfirmationCount(
  user: SafeUser,
): Promise<number> {
  const { returns } = pendingOutOfficeQueuesSql(user);
  if (!returns) return 0;
  const result = await query<{ count: number }>(`SELECT COUNT(*)::int AS count ${returns}`, [user.id]);
  return Number(result.rows[0]?.count || 0);
});

/** Allows Admin, another accountant, or the approver when the applicant is the sole accountant. */
export async function canConfirmOutOfficeReturn(
  user: SafeUser,
  request: Pick<OutOfficeDetail, "id" | "employee_id" | "approver_id" | "status" | "request_kind">,
  applicantRoles: UserRole[],
): Promise<boolean> {
  if (request.status !== "APPROVED" || request.request_kind !== "OUTING") return false;
  const departure = await query<{ confirmed: boolean }>(
    "SELECT request_kind = 'OUTING' AND actual_departure_at IS NOT NULL AS confirmed FROM out_office_requests WHERE id = $1",
    [request.id],
  );
  if (!departure.rows[0]?.confirmed) return false;
  if (hasRole(user, "ADMIN")) return user.id !== request.employee_id;
  if (hasRole(user, "ACCOUNTANT")) return user.id !== request.employee_id;
  if (
    (!hasRole(user, "MANAGER") && !hasRole(user, "DIRECTOR")) ||
    !applicantRoles.includes("ACCOUNTANT") ||
    request.approver_id !== user.id
  ) {
    return false;
  }

  const result = await query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
       FROM users
      WHERE 'ACCOUNTANT' = ANY(roles)
        AND is_active = TRUE
        AND employment_status = 'ACTIVE'`,
  );
  return Number(result.rows[0]?.count || 0) === 1;
}

export interface ScopedOutOfficeFilter {
  status?: string;
  requestId?: string;
  lateReturn?: boolean;
  lateEarlyOnly?: boolean;
  actualTracking?: boolean;
  /** Chỉ đơn ra ngoài đã hoàn tất có tăng ca sau 18:00. */
  overtimeOnly?: boolean;
  employeeId?: string;
  departmentId?: string;
  teamId?: string;
  fromDate?: string;
  toDate?: string;
  /** "delay": trễ về nhiều nhất trước; mặc định: mới nhất trước. */
  sort?: "latest" | "delay";
}

/** Điều kiện của danh sách đơn theo phạm vi quyền, dùng chung cho đọc và đếm. */
function scopedOutOfficeWhere(user: SafeUser, filter: ScopedOutOfficeFilter) {
  const scope = buildReportDataScope(user, "u");
  const params: unknown[] = [...scope.params];
  const conditions: string[] = [scope.whereSql];

  if (filter.status && filter.status !== "ALL") {
    if (filter.status === "TRACKED") {
      conditions.push(`oo.status IN ('APPROVED', 'COMPLETED')`);
    } else {
      params.push(filter.status);
      conditions.push(`oo.status = $${params.length}`);
    }
  }
  if (filter.lateReturn) {
    conditions.push(
      `oo.status = 'COMPLETED' AND ${IS_LATE_RETURN_SQL}`,
    );
  }
  if (filter.lateEarlyOnly) {
    conditions.push(`oo.request_kind IN ('LATE_ARRIVAL', 'EARLY_DEPARTURE')`);
  }
  if (filter.actualTracking) {
    // Chỉ đơn ra ngoài đã ghi nhận giờ về (khớp ô "đã xác nhận về" trên Tổng quan).
    conditions.push(
      "oo.status = 'COMPLETED' AND oo.request_kind = 'OUTING' AND oo.actual_return_at IS NOT NULL",
    );
  }
  if (filter.overtimeOnly) {
    conditions.push(`oo.status = 'COMPLETED' AND ${OVERTIME_MINUTES_SQL} > 0`);
  }
  if (filter.employeeId) {
    params.push(filter.employeeId);
    conditions.push(`oo.employee_id = $${params.length}`);
  }
  if (filter.departmentId === "none") {
    conditions.push(`u.department_id IS NULL`);
  } else if (filter.departmentId) {
    params.push(filter.departmentId);
    conditions.push(`u.department_id = $${params.length}`);
  }
  if (filter.requestId) {
    params.push(filter.requestId);
    conditions.push(`oo.id = $${params.length}`);
  }
  if (filter.teamId) {
    params.push(filter.teamId);
    conditions.push(`u.team_id = $${params.length}`);
  }
  if (filter.fromDate) {
    params.push(filter.fromDate);
    conditions.push(`oo.request_date >= $${params.length}`);
  }
  if (filter.toDate) {
    params.push(filter.toDate);
    conditions.push(`oo.request_date <= $${params.length}`);
  }
  return { whereSql: conditions.join(" AND "), params };
}

/** Tổng số đơn khớp bộ lọc của `getScopedOutOfficeRequests` (để phân trang). */
export async function countScopedOutOfficeRequests(
  user: SafeUser,
  filter: ScopedOutOfficeFilter = {},
): Promise<number> {
  const { whereSql, params } = scopedOutOfficeWhere(user, filter);
  const result = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
       FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id
      WHERE ${whereSql}`,
    params,
  );
  return result.rows[0].total;
}

/**
 * Lấy đơn ra ngoài theo phạm vi quyền của người dùng (cá nhân / phòng / team / toàn công ty).
 * Hỗ trợ lọc theo trạng thái, nhân viên cụ thể, và khoảng ngày ra ngoài.
 */
export async function getScopedOutOfficeRequests(
  user: SafeUser,
  filter: ScopedOutOfficeFilter = {},
  rowLimit?: RowLimit,
): Promise<OutOfficeDetail[]> {
  const { whereSql, params } = scopedOutOfficeWhere(user, filter);
  const sql = `
    SELECT 
      oo.id,
      oo.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      d.name AS department_name,
      t.name AS team_name,
      TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
      TO_CHAR(oo.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(oo.end_time, 'HH24:MI') AS end_time,
      oo.estimated_hours::float AS estimated_hours,
      oo.request_kind,
      oo.reason_type,
      oo.reason,
      oo.status,
      oo.approver_id,
      app.full_name AS approver_name,
      oo.rejection_reason,
      u.roles AS applicant_roles,
      u.manager_id AS applicant_manager_id,
      u.team_id AS applicant_team_id,
      oo.created_at,
      oo.updated_at,
      TO_CHAR(oo.actual_return_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_return_at,
      TO_CHAR(oo.actual_departure_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_departure_at,
      oo.return_document_file_name,
      (oo.return_photo_data IS NOT NULL) AS has_return_photo,
      ${OUT_OFFICE_TIME_COLUMNS_SQL}
    FROM out_office_requests oo
    JOIN users u ON oo.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON oo.approver_id = app.id
    WHERE ${whereSql}
    ORDER BY ${
      filter.sort === "delay"
        ? `${RETURN_DELTA_SQL} DESC NULLS LAST, oo.request_date DESC, oo.created_at DESC, oo.id`
        : "oo.request_date DESC, oo.created_at DESC, oo.id"
    }
    ${pushRowLimit(params, rowLimit)}
  `;

  const res = await query<OutOfficeDetail>(sql, params);
  return res.rows;
}

/**
 * Quyền xem đơn ra ngoài, dùng chung cho trang chi tiết và trang in:
 * chủ đơn, quản lý trong phạm vi và người đang được xác nhận ra/về.
 */
export async function getOutOfficeViewAccess(
  user: SafeUser,
  request: OutOfficeDetail,
  applicant: SafeUser,
) {
  const isOwner = user.id === request.employee_id;
  const hasManagerialAccess = canAccessUserData(user, applicant);
  const canConfirmReturn =
    request.status === "APPROVED" &&
    Boolean(request.actual_departure_at) &&
    (await canConfirmOutOfficeReturn(user, request, applicant.roles));
  const canConfirmDeparture =
    canConfirmOutOfficeDepartures(user) &&
    !isOwner &&
    request.status === "APPROVED" &&
    !request.actual_departure_at;
  return {
    isOwner,
    hasManagerialAccess,
    canConfirmReturn,
    canConfirmDeparture,
    canView: isOwner || hasManagerialAccess || canConfirmReturn || canConfirmDeparture,
  };
}

export type OngoingOuting = {
  id: string;
  request_kind: "OUTING" | "EARLY_DEPARTURE";
  request_date: string;
  start_time: string;
  end_time: string;
  /** Bảo vệ đã xác nhận ra, còn chờ xác nhận về. */
  has_departed: boolean;
};

/** Đơn đã duyệt mà chính người nộp phải làm bước tiếp theo (đưa Bảo vệ xem, tải ảnh về). */
export async function getOngoingOutings(employeeId: string): Promise<OngoingOuting[]> {
  const result = await query<OngoingOuting>(
    `SELECT id, request_kind,
            TO_CHAR(request_date, 'YYYY-MM-DD') AS request_date,
            TO_CHAR(start_time, 'HH24:MI') AS start_time,
            TO_CHAR(end_time, 'HH24:MI') AS end_time,
            actual_departure_at IS NOT NULL AS has_departed
       FROM out_office_requests
      WHERE employee_id = $1
        AND status = 'APPROVED'
        AND ((request_kind = 'OUTING' AND actual_departure_at IS NOT NULL)
          OR (request_kind IN ('OUTING', 'EARLY_DEPARTURE') AND actual_departure_at IS NULL
              AND request_date >= (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
      ORDER BY has_departed DESC, request_date, start_time
      LIMIT 3`,
    [employeeId],
  );
  return result.rows;
}
