import type { PoolClient } from "pg";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";
import { mergeAttendance, type AttendanceRow, type AttendanceSource } from "./merge-attendance";
import type { CompanyTimesheetRow } from "./queries";
import type { DayCells } from "./types";

/** Gộp giờ chấm công của file vào bản đang giữ. Gọi trong transaction đã khoá bảng công. */
export async function saveAttendance(
  client: PoolClient,
  month: string,
  rows: AttendanceRow[],
  source: AttendanceSource,
): Promise<void> {
  const firstDay = `${month}-01`;
  const old = await query<AttendanceRow>(
    `SELECT id, user_id AS "userId", employee_code AS "employeeCode", employee_name AS "employeeName", section, days
       FROM attendance_rows WHERE month = $1::date ORDER BY row_order`,
    [firstDay],
    client,
  );
  const merged = mergeAttendance(old.rows, rows, source);
  if (!merged) return;
  await query("DELETE FROM attendance_rows WHERE month = $1::date", [firstDay], client);
  await query(
    `INSERT INTO attendance_rows (id, month, row_order, user_id, employee_code, employee_name, section, days)
     SELECT COALESCE(x.id, gen_random_uuid()), $1::date, x.row_order, x.user_id, x.employee_code,
            x.employee_name, x.section, x.days
       FROM jsonb_to_recordset($2::jsonb) AS x(
         id uuid, row_order int, user_id uuid, employee_code text, employee_name text, section text, days jsonb)`,
    [
      firstDay,
      JSON.stringify(
        merged.map((row, index) => ({
          id: row.id ?? null,
          row_order: index,
          user_id: row.userId,
          employee_code: row.employeeCode,
          employee_name: row.employeeName,
          section: row.section,
          days: row.days,
        })),
      ),
    ],
    client,
  );
}

/** Các tháng đang giữ giờ chấm công, mới nhất trước. */
export async function getAttendanceMonths(): Promise<Array<{ month: string; updated_at: Date }>> {
  const result = await query<{ month: string; updated_at: Date }>(
    `SELECT TO_CHAR(month, 'YYYY-MM') AS month, MAX(updated_at) AS updated_at
       FROM attendance_rows GROUP BY attendance_rows.month ORDER BY attendance_rows.month DESC LIMIT 60`,
  );
  return result.rows;
}

/** Giờ chấm công cả công ty trong một tháng. Nơi gọi phải kiểm tra quyền. */
export async function getCompanyAttendance(month: string): Promise<CompanyTimesheetRow[]> {
  const result = await query<CompanyTimesheetRow>(
    `SELECT r.id, r.user_id, r.employee_code, r.employee_name, r.section, NULL AS totals, r.days,
            u.department_id, d.name AS department_name,
            u.team_id, tm.name AS team_name, tm.department_id AS team_department_id
       FROM attendance_rows r
       LEFT JOIN users u ON u.id = r.user_id
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN teams tm ON tm.id = u.team_id
      WHERE r.month = $1::date
      ORDER BY r.row_order`,
    [`${month}-01`],
  );
  return result.rows;
}

export interface AttendanceDetail {
  id: string;
  user_id: string | null;
  employee_code: string | null;
  employee_name: string;
  section: string;
  days: DayCells[];
  month: string;
  updated_at: Date;
}

const DETAIL_SELECT = `
  SELECT id, user_id, employee_code, employee_name, section, days, TO_CHAR(month, 'YYYY-MM') AS month, updated_at
    FROM attendance_rows`;

/** Giờ chấm công của một người. Trả về null nếu người xem không có quyền. */
export async function getAttendanceRow(viewer: SafeUser, id: string): Promise<AttendanceDetail | null> {
  if (!canAccessTimesheets(viewer)) return null;
  const result = await query<AttendanceDetail>(`${DETAIL_SELECT} WHERE id = $1`, [id]);
  return result.rows[0] ?? null;
}

/** Giờ chấm công ứng với một dòng bảng công, để đối chiếu với số công. Nơi gọi phải kiểm tra quyền. */
export async function findAttendance(sheet: {
  month: string;
  employee_code: string | null;
  employee_name: string;
}): Promise<AttendanceDetail | null> {
  const result = await query<AttendanceDetail>(
    `${DETAIL_SELECT}
      WHERE month = $1::date AND employee_code IS NOT DISTINCT FROM $2 AND employee_name = $3
      LIMIT 1`,
    [`${sheet.month}-01`, sheet.employee_code, sheet.employee_name],
  );
  return result.rows[0] ?? null;
}
