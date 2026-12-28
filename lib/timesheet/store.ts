import type { PoolClient } from "pg";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { saveAttendance } from "./attendance";
import { checkRows, matchAccounts } from "./check";
import { monthLabel } from "./month";
import { parseTimesheetWorkbook, TimesheetFileError } from "./parse-workbook";
import { getAccountsWithCode, getApprovedLeavesInMonth, writeTimesheetAudit } from "./queries";

/** Số bất kỳ, chỉ cần cố định: tải lên, đồng bộ, chốt và xoá không được chạy chồng nhau. */
const TIMESHEET_LOCK_KEY = 728190021;

export const lockTimesheets = (client: PoolClient) =>
  query("SELECT pg_advisory_xact_lock($1)", [TIMESHEET_LOCK_KEY], client);

type SaveTarget =
  | { status: "DRAFT"; userId: string }
  /** Bản đồng bộ từ Google Sheet. */
  | { status: "PROVISIONAL" };

/**
 * Đọc sheet của `month`, đối chiếu rồi lưu, thay bản cùng trạng thái của tháng đó.
 * Ném TimesheetFileError nếu file không dùng được (khi đó dữ liệu cũ giữ nguyên).
 * Trả về null nếu là bản đồng bộ mà tháng đã chốt.
 */
export async function saveTimesheetFile(
  bytes: Buffer,
  fileName: string,
  month: string,
  target: SaveTarget,
): Promise<{ rowCount: number } | null> {
  const isSync = target.status === "PROVISIONAL";
  const sheet = parseTimesheetWorkbook(bytes, month, { requireSheetName: isSync });
  const [accounts, leaves] = await Promise.all([getAccountsWithCode(), getApprovedLeavesInMonth(month)]);
  const { rows, issues: matchIssues } = matchAccounts(sheet.rows, accounts);
  const issues = [...matchIssues, ...checkRows(sheet, rows, month, leaves)];
  const firstDay = `${month}-01`;

  return withTransaction(async (client) => {
    await lockTimesheets(client);
    // Cả khi tháng đã chốt: giữ giờ chấm công không làm đổi bảng công.
    await saveAttendance(client, month, rows, isSync ? "SYNC" : "UPLOAD");
    if (isSync) {
      const current = await query<{ status: string; row_count: number }>(
        `SELECT t.status, (SELECT COUNT(*)::int FROM timesheet_rows r WHERE r.timesheet_id = t.id) AS row_count
           FROM timesheets t WHERE t.month = $1::date AND t.status <> 'DRAFT'`,
        [firstDay],
        client,
      );
      const visible = current.rows[0];
      if (visible?.status === "PUBLISHED") return null;
      // Đồng bộ trúng lúc Kế toán đang sửa dở: thà giữ bản cũ còn hơn làm nhân viên mất công.
      if (visible && rows.length * 2 < visible.row_count) {
        throw new TimesheetFileError(
          `${monthLabel(month)} chỉ còn ${rows.length} người (bản trước có ${visible.row_count}), nên giữ bản trước.`,
        );
      }
    }

    await query("DELETE FROM timesheets WHERE month = $1::date AND status = $2", [firstDay, target.status], client);
    const inserted = await query<{ id: string }>(
      `INSERT INTO timesheets (month, status, source, file_name, sheet_name, has_totals, issues, uploaded_by)
       VALUES ($1::date, $2, $3, $4, $5, $6, $7::jsonb, $8) RETURNING id`,
      [
        firstDay, target.status, isSync ? "SYNC" : "UPLOAD", fileName.slice(0, 255), sheet.sheetName,
        sheet.hasTotals, JSON.stringify(issues), target.status === "DRAFT" ? target.userId : null,
      ],
      client,
    );
    const { id } = inserted.rows[0];
    await query(
      `INSERT INTO timesheet_rows
         (timesheet_id, row_order, user_id, employee_code, employee_name, section, days, totals)
       SELECT $1, x.row_order, x.user_id, x.employee_code, x.employee_name, x.section, x.days, x.totals
         FROM jsonb_to_recordset($2::jsonb) AS x(
           row_order int, user_id uuid, employee_code text, employee_name text,
           section text, days jsonb, totals jsonb)`,
      [
        id,
        JSON.stringify(
          rows.map((row, index) => ({
            row_order: index,
            user_id: row.userId,
            employee_code: row.employeeCode,
            employee_name: row.employeeName,
            section: row.section,
            days: row.days,
            totals: row.totals,
          })),
        ),
      ],
      client,
    );
    if (target.status === "DRAFT") {
      await writeTimesheetAudit(client, target.userId, "UPLOAD_TIMESHEET", id, {
        month, rows: rows.length, issues: issues.length,
      });
    }
    return { rowCount: rows.length };
  });
}
