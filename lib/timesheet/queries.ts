import type { PoolClient } from "pg";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";
import { daysInMonth, isoDateOf } from "./month";
import type { Account, ApprovedLeave } from "./check";
import type { DayCells, TimesheetIssue, TimesheetStatus, TimesheetTotals } from "./types";

const MONTH_SQL = "TO_CHAR(t.month, 'YYYY-MM')";

export interface TimesheetDetail {
  id: string;
  user_id: string | null;
  employee_code: string | null;
  employee_name: string;
  section: string;
  days: DayCells[];
  totals: TimesheetTotals | null;
  month: string;
  status: TimesheetStatus;
  uploaded_at: Date;
}

const DETAIL_SELECT = `
  SELECT r.id, r.user_id, r.employee_code, r.employee_name, r.section, r.days, r.totals,
         ${MONTH_SQL} AS month, t.status, t.uploaded_at
    FROM timesheet_rows r
    JOIN timesheets t ON t.id = r.timesheet_id`;

/** Các tháng (tạm tính hoặc đã chốt) có công của chính người này, mới nhất trước. */
export async function getMyTimesheetMonths(userId: string): Promise<string[]> {
  const result = await query<{ month: string }>(
    `SELECT ${MONTH_SQL} AS month
       FROM timesheet_rows r
       JOIN timesheets t ON t.id = r.timesheet_id
      WHERE r.user_id = $1 AND t.status <> 'DRAFT'
      ORDER BY t.month DESC
      LIMIT 60`,
    [userId],
  );
  return result.rows.map((row) => row.month);
}

export async function getMyTimesheet(userId: string, month: string): Promise<TimesheetDetail | null> {
  const result = await query<TimesheetDetail>(
    `${DETAIL_SELECT}
      WHERE r.user_id = $1 AND t.status <> 'DRAFT' AND t.month = $2::date`,
    [userId, `${month}-01`],
  );
  return result.rows[0] ?? null;
}

/** Một dòng công theo id, kể cả bản nháp. Trả về null nếu người xem không có quyền. */
export async function getTimesheetRow(viewer: SafeUser, rowId: string): Promise<TimesheetDetail | null> {
  if (!canAccessTimesheets(viewer)) return null;
  const result = await query<TimesheetDetail>(`${DETAIL_SELECT} WHERE r.id = $1`, [rowId]);
  return result.rows[0] ?? null;
}

export interface CompanyTimesheetRow {
  id: string;
  user_id: string | null;
  employee_code: string | null;
  employee_name: string;
  section: string;
  /** Phòng ban, team hiện tại của tài khoản đã gắn; chưa gắn tài khoản thì null. */
  department_id: string | null;
  department_name: string | null;
  team_id: string | null;
  team_name: string | null;
  /** Phòng ban mà team thuộc về. */
  team_department_id: string | null;
  totals: TimesheetTotals | null;
  days: DayCells[];
}

/** Mọi người trong bảng công một tháng (kèm công từng ngày). Nơi gọi phải kiểm tra quyền. */
export async function getCompanyTimesheet(
  month: string,
  isDraft: boolean,
): Promise<CompanyTimesheetRow[]> {
  const result = await query<CompanyTimesheetRow>(
    `SELECT r.id, r.user_id, r.employee_code, r.employee_name, r.section, r.totals, r.days,
            u.department_id, d.name AS department_name,
            u.team_id, tm.name AS team_name, tm.department_id AS team_department_id
       FROM timesheet_rows r
       JOIN timesheets t ON t.id = r.timesheet_id
       LEFT JOIN users u ON u.id = r.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN teams tm ON tm.id = u.team_id
      WHERE t.month = $1::date AND (t.status = 'DRAFT') = $2
      ORDER BY r.row_order`,
    [`${month}-01`, isDraft],
  );
  return result.rows;
}

export interface VisibleTimesheet {
  month: string;
  status: TimesheetStatus;
  /** FALSE: tháng mới có giờ chấm công vào/ra, chưa có số công. */
  has_totals: boolean;
  uploaded_at: Date;
}

/** Bảng công đang dùng, mỗi tháng một bản (tạm tính hoặc đã chốt). */
export async function getVisibleTimesheets(): Promise<VisibleTimesheet[]> {
  const result = await query<VisibleTimesheet>(
    `SELECT ${MONTH_SQL} AS month, t.status, t.has_totals, t.uploaded_at FROM timesheets t
      WHERE t.status <> 'DRAFT' ORDER BY t.month DESC LIMIT 60`,
  );
  return result.rows;
}

export interface TimesheetSummary {
  id: string;
  month: string;
  status: TimesheetStatus;
  file_name: string;
  sheet_name: string;
  has_totals: boolean;
  issues: TimesheetIssue[];
  uploaded_at: Date;
  published_at: Date | null;
  uploader_name: string | null;
  row_count: number;
  linked_count: number;
}

/** Các bảng công đã tải lên, bản nháp trước. Nơi gọi phải kiểm tra quyền. */
export async function getTimesheetSummaries(): Promise<TimesheetSummary[]> {
  const result = await query<TimesheetSummary>(
    `SELECT t.id, ${MONTH_SQL} AS month, t.status, t.file_name, t.sheet_name, t.has_totals,
            -- Đã chốt thì không cần danh sách điểm cần kiểm tra.
            CASE WHEN t.status <> 'PUBLISHED' THEN t.issues ELSE '[]'::jsonb END AS issues,
            t.uploaded_at, t.published_at, u.full_name AS uploader_name,
            c.row_count, c.linked_count
       FROM timesheets t
       LEFT JOIN users u ON u.id = t.uploaded_by
       CROSS JOIN LATERAL (
         SELECT COUNT(*)::int AS row_count, COUNT(r.user_id)::int AS linked_count
           FROM timesheet_rows r WHERE r.timesheet_id = t.id
       ) c
      ORDER BY t.status, t.month DESC
      LIMIT 60`,
  );
  return result.rows;
}

export async function getAccountsWithCode(): Promise<Account[]> {
  const result = await query<Account>(
    "SELECT id, employee_code, full_name FROM users WHERE employee_code IS NOT NULL",
  );
  return result.rows;
}

/** Đơn nghỉ đã duyệt xong có ngày nằm trong tháng (cùng trạng thái với trang Báo cáo). */
export async function getApprovedLeavesInMonth(month: string): Promise<ApprovedLeave[]> {
  const result = await query<ApprovedLeave>(
    `SELECT employee_id, TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
            TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date, start_day_part, end_day_part
       FROM leave_requests
      WHERE status IN ('WAITING_FOR_DOC', 'COMPLETED')
        AND start_date <= $2::date AND end_date >= $1::date`,
    [isoDateOf(month, 1), isoDateOf(month, daysInMonth(month))],
  );
  return result.rows;
}

export async function writeTimesheetAudit(
  client: PoolClient,
  actorId: string,
  action: "UPLOAD_TIMESHEET" | "PUBLISH_TIMESHEET" | "DELETE_TIMESHEET",
  timesheetId: string,
  details: Record<string, unknown>,
): Promise<void> {
  await query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_data)
     VALUES ($1, $2, 'TIMESHEET', $3, $4::jsonb)`,
    [actorId, action, timesheetId, JSON.stringify(details)],
    client,
  );
}
