import "server-only";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { query } from "@/lib/db/pool";
import { createInAppNotifications } from "@/lib/notifications/in-app";
import { downloadSheetWorkbook, GoogleSheetError } from "./google-sheet";
import { monthLabel, previousMonth } from "./month";
import { MissingSheetError, monthOfSheetName, TimesheetFileError } from "./parse-workbook";
import { getPositionGaps, newPositionGaps, type PositionGap } from "./position-gaps";
import { readSheetTabs, type SheetTab } from "./read-tabs";
import { saveTimesheetFile } from "./store";
import { saveSheetTabs } from "./tabs";

const MAX_ATTEMPTS = 3;
/** Đầu tháng Kế toán có thể chưa tạo sheet mới: tới hết ngày này chưa coi là lỗi. */
const NEW_SHEET_GRACE_DAYS = 3;

export type SyncStatus = "RUNNING" | "OK" | "RETRY" | "ERROR";
type SyncResult = { status: Exclude<SyncStatus, "RUNNING">; message: string };

export interface TimesheetSync {
  enabled: boolean;
  file_id: string | null;
  /** "HH:MM", giờ Việt Nam. */
  run_time: string;
  last_run_at: Date | null;
  last_status: SyncStatus | null;
  last_message: string | null;
}

export async function getTimesheetSync(): Promise<TimesheetSync | null> {
  const result = await query<TimesheetSync>(
    `SELECT enabled, file_id, TO_CHAR(run_time, 'HH24:MI') AS run_time, last_run_at, last_status, last_message
       FROM timesheet_sync WHERE id = 1`,
  );
  return result.rows[0] ?? null;
}

export async function saveTimesheetSync(
  settings: { enabled: boolean; fileId: string | null; runTime: string },
  userId: string,
): Promise<void> {
  await query(
    `INSERT INTO timesheet_sync AS s (id, enabled, file_id, run_time, updated_by)
     VALUES (1, $1, $2, $3::time, $4)
     ON CONFLICT (id) DO UPDATE SET
       enabled = $1, file_id = $2, run_time = $3::time, updated_by = $4, updated_at = NOW(), attempts = 0,
       -- Giờ mới còn ở phía trước thì hôm nay chạy tiếp; đã qua thì đợi ngày mai.
       last_run_date = CASE WHEN $3::time > (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::time
                            THEN NULL ELSE (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date END`,
    [settings.enabled, settings.fileId, settings.runTime, userId],
  );
}

/** Tháng này, và tháng trước nếu Kế toán chưa chốt bản tạm tính: thiếu hoặc sai là lỗi. */
async function requiredMonths(currentMonth: string): Promise<string[]> {
  const previous = previousMonth(currentMonth);
  const open = await query(
    "SELECT 1 FROM timesheets WHERE month = $1::date AND status = 'PROVISIONAL'",
    [`${previous}-01`],
  );
  return open.rows.length ? [previous, currentMonth] : [currentMonth];
}

async function syncFile(fileId: string): Promise<SyncResult> {
  const today = getVietnamCurrentDate();
  const currentMonth = today.slice(0, 7);
  const { name, bytes } = await downloadSheetWorkbook(fileId);

  let tabs: SheetTab[];
  try {
    tabs = readSheetTabs(bytes);
  } catch (error) {
    if (!(error instanceof TimesheetFileError)) throw error;
    return { status: "ERROR", message: error.message };
  }
  await saveSheetTabs(tabs);

  const required = await requiredMonths(currentMonth);
  const inFile = tabs
    .map((tab) => monthOfSheetName(tab.name) ?? "")
    .filter((month) => month && month <= currentMonth);
  const months = Array.from(new Set([...required, ...inFile])).sort();

  let failed = false;
  const messages = [`Đã đọc ${tabs.length} sheet.`];
  for (const month of months) {
    try {
      const saved = await saveTimesheetFile(bytes, name, month, { status: "PROVISIONAL" });
      messages.push(saved ? `${monthLabel(month)}: ${saved.rowCount} người.` : `${monthLabel(month)} đã chốt, không đồng bộ.`);
    } catch (error) {
      if (!(error instanceof TimesheetFileError)) throw error;
      const sheetNotReady =
        error instanceof MissingSheetError && month === currentMonth &&
        Number(today.slice(8)) <= NEW_SHEET_GRACE_DAYS;
      // Sheet tháng cũ sai thì chỉ ghi lại, không báo lỗi mỗi ngày.
      if (!sheetNotReady && required.includes(month)) failed = true;
      messages.push(error.message);
    }
  }
  return { status: failed ? "ERROR" : "OK", message: messages.join(" ") };
}

/** Đồng bộ ngay và ghi lại kết quả. Không ném lỗi. */
export async function runTimesheetSync(fileId: string): Promise<SyncResult> {
  let result: SyncResult;
  try {
    const gapsBefore = await getPositionGaps();
    result = await syncFile(fileId);
    await notifyNewPositionGaps(gapsBefore);
  } catch (error) {
    if (error instanceof GoogleSheetError) {
      result = { status: error.retryable ? "RETRY" : "ERROR", message: error.message };
    } else {
      console.error("[Timesheet Sync Error]", error instanceof Error ? error.message : error);
      result = { status: "RETRY", message: "Lỗi hệ thống khi đồng bộ." };
    }
  }
  await query(
    "UPDATE timesheet_sync SET last_run_at = NOW(), last_status = $1, last_message = $2 WHERE id = 1",
    [result.status, result.message],
  ).catch(() => undefined);
  return result;
}

async function notifyAdmins(title: string, body: string, url: string): Promise<void> {
  const recipients = await query<{ id: string }>(
    `SELECT id FROM users
      WHERE 'ADMIN' = ANY(roles)
        AND is_active = TRUE AND employment_status = 'ACTIVE'`,
  );
  await createInAppNotifications(recipients.rows.map((row) => row.id), {
    type: "TIMESHEET_SYNC",
    title,
    body,
    url,
  });
}

const notifyFailure = (message: string) =>
  notifyAdmins("Không đồng bộ được bảng công", `${message} Ứng dụng giữ bản gần nhất.`, "/timesheet/import");

/** Chỉ báo chỗ lệch mới, không nhắc lại mỗi ngày. Báo lỗi thì bỏ qua: bảng công đã lưu xong. */
async function notifyNewPositionGaps(before: PositionGap[]): Promise<void> {
  try {
    const added = newPositionGaps(before, await getPositionGaps());
    if (!added.length) return;
    const names = added.slice(0, 3).map((gap) =>
      `${gap.full_name} (ứng dụng: ${gap.position || "chưa có"}, bảng công: ${gap.section})`);
    const more = added.length > 3 ? ` và ${added.length - 3} người khác` : "";
    await notifyAdmins(
      `${added.length} người có Chức vụ khác Bộ phận`,
      `${names.join("; ")}${more}.`,
      "/timesheet/import#chuc-vu",
    );
  } catch (error) {
    console.error("[Timesheet Position Gap Error]", error instanceof Error ? error.message : error);
  }
}

/**
 * Gọi mỗi phút. Tới giờ đã đặt thì chạy một lần trong ngày; máy chủ tắt đúng giờ đó thì chạy bù
 * khi bật lại. Câu UPDATE giữ chỗ nên nhiều tiến trình cùng gọi vẫn chỉ một nơi chạy.
 */
export async function runScheduledTimesheetSync(): Promise<SyncResult | null> {
  const claimed = await query<{ file_id: string; attempts: number }>(
    `WITH vn AS (SELECT NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh' AS now)
     UPDATE timesheet_sync s
        SET attempts = CASE WHEN s.last_run_date = vn.now::date THEN s.attempts + 1 ELSE 1 END,
            last_run_date = vn.now::date, last_run_at = NOW(), last_status = 'RUNNING'
       FROM vn
      WHERE s.id = 1 AND s.enabled AND s.file_id IS NOT NULL AND vn.now::time >= s.run_time
        AND (s.last_run_date IS DISTINCT FROM vn.now::date
             OR (s.last_status IN ('RETRY', 'RUNNING') AND s.attempts < $1
                 AND s.last_run_at < NOW() - INTERVAL '10 minutes'))
      RETURNING s.file_id, s.attempts`,
    [MAX_ATTEMPTS],
  );
  const run = claimed.rows[0];
  if (!run) return null;
  const result = await runTimesheetSync(run.file_id);
  if (result.status === "ERROR" || (result.status === "RETRY" && run.attempts >= MAX_ATTEMPTS)) {
    await notifyFailure(result.message);
  }
  return result;
}
