"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { isUuid } from "@/lib/validation/uuid";
import { parseSheetFileId } from "./google-sheet";
import { monthLabel, validMonth } from "./month";
import { TimesheetFileError } from "./parse-workbook";
import { getPositionGaps } from "./position-gaps";
import { writeTimesheetAudit } from "./queries";
import { lockTimesheets, saveTimesheetFile } from "./store";
import { getTimesheetSync, runTimesheetSync, saveTimesheetSync } from "./sync";
import type { TimesheetStatus } from "./types";

export type TimesheetActionState = { success?: string; error?: string };

/** Dưới bodySizeLimit của Server Actions (next.config.mjs). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const NO_PERMISSION = "Bạn không có quyền quản lý bảng công.";
const NOT_FOUND = "Bảng công này không còn. Hãy tải lại trang.";

function logAndExplain(action: string, error: unknown): TimesheetActionState {
  console.error(`[${action} Timesheet Error]`, error instanceof Error ? error.message : error);
  return { error: "Không thể thực hiện lúc này. Vui lòng thử lại sau." };
}

/** Đọc file, đối chiếu rồi lưu thành bản nháp của tháng (thay bản nháp cũ nếu có). */
export async function uploadTimesheetAction(
  _prevState: TimesheetActionState | null,
  formData: FormData,
): Promise<TimesheetActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };

  const month = validMonth(formData.get("month"));
  if (!month) return { error: "Hãy chọn tháng của bảng công." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Hãy chọn file Excel bảng công." };
  if (file.size > MAX_FILE_BYTES) return { error: "File quá lớn (tối đa 5MB)." };

  try {
    const saved = await saveTimesheetFile(Buffer.from(await file.arrayBuffer()), file.name, month, {
      status: "DRAFT",
      userId: user.id,
    });
    revalidatePath("/timesheet/import");
    return { success: `Đã đọc ${saved?.rowCount ?? 0} người của ${monthLabel(month)}. Hãy kiểm tra bản nháp rồi chốt công.` };
  } catch (error) {
    if (error instanceof TimesheetFileError) return { error: error.message };
    return logAndExplain("Upload", error);
  }
}

/**
 * Chốt bảng công từ bản nháp (tải tay) hoặc bản tạm tính (đồng bộ): thành bản chính thức duy nhất
 * của tháng, từ lúc này tháng đó không đồng bộ nữa.
 */
export async function publishTimesheetAction(
  _prevState: TimesheetActionState | null,
  formData: FormData,
): Promise<TimesheetActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const id = formData.get("id");
  if (!isUuid(id)) return { error: NOT_FOUND };

  try {
    const month = await withTransaction(async (client) => {
      await lockTimesheets(client);
      const draft = await query<{ month: string }>(
        `SELECT TO_CHAR(month, 'YYYY-MM') AS month FROM timesheets
          WHERE id = $1 AND status <> 'PUBLISHED' FOR UPDATE`,
        [id],
        client,
      );
      if (!draft.rows[0]) return null;
      const { month } = draft.rows[0];
      await query("DELETE FROM timesheets WHERE month = $1::date AND status <> 'DRAFT' AND id <> $2", [`${month}-01`, id], client);
      await query(
        "UPDATE timesheets SET status = 'PUBLISHED', published_by = $2, published_at = NOW() WHERE id = $1",
        [id, user.id],
        client,
      );
      await writeTimesheetAudit(client, user.id, "PUBLISH_TIMESHEET", id, { month });
      return month;
    });
    if (!month) return { error: NOT_FOUND };
    revalidatePath("/timesheet/import");
    return { success: `Đã chốt bảng công ${monthLabel(month)}.` };
  } catch (error) {
    return logAndExplain("Publish", error);
  }
}

/** Xoá bản nháp, hoặc gỡ bảng công nhân viên đang xem. */
export async function deleteTimesheetAction(
  _prevState: TimesheetActionState | null,
  formData: FormData,
): Promise<TimesheetActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const id = formData.get("id");
  if (!isUuid(id)) return { error: NOT_FOUND };

  try {
    const deleted = await withTransaction(async (client) => {
      await lockTimesheets(client);
      const result = await query<{ month: string; status: TimesheetStatus }>(
        "DELETE FROM timesheets WHERE id = $1 RETURNING TO_CHAR(month, 'YYYY-MM') AS month, status",
        [id],
        client,
      );
      const row = result.rows[0];
      if (row) await writeTimesheetAudit(client, user.id, "DELETE_TIMESHEET", id, row);
      return row;
    });
    if (!deleted) return { error: NOT_FOUND };
    revalidatePath("/timesheet/import");
    return { success: `Đã xoá bảng công ${monthLabel(deleted.month)}.` };
  } catch (error) {
    return logAndExplain("Delete", error);
  }
}

/**
 * Admin đổi Chức vụ của những người đã chọn theo Bộ phận ở bảng công. Chỉ đổi người vẫn còn lệch
 * đúng như lúc xem: ai vừa được sửa, hoặc bảng công vừa đồng bộ sang tên khác, thì bỏ qua.
 */
export async function applySectionToPositionAction(
  _prevState: TimesheetActionState | null,
  formData: FormData,
): Promise<TimesheetActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const userIds = Array.from(new Set(formData.getAll("userId")));
  if (userIds.length === 0 || !userIds.every(isUuid)) return { error: "Hãy chọn ít nhất một người." };
  const lower = (value: unknown) => String(value ?? "").toLocaleLowerCase("vi");
  const position = lower(formData.get("position"));
  const section = lower(formData.get("section"));

  try {
    const changed = await withTransaction(async (client) => {
      await query("SELECT id FROM users WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE", [userIds], client);
      const gaps = (await getPositionGaps(client)).filter(
        (gap) => userIds.includes(gap.user_id) && lower(gap.position) === position && lower(gap.section) === section,
      );
      if (gaps.length === 0) return null;
      const ids = gaps.map((gap) => gap.user_id);
      const newPosition = gaps[0].section;
      await query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
         SELECT $1, 'UPDATE_EMPLOYEE', 'USER', id, jsonb_build_object('position', position), jsonb_build_object('position', $3::text)
           FROM users WHERE id = ANY($2::uuid[])`,
        [user.id, ids, newPosition],
        client,
      );
      await query("UPDATE users SET position = $2, updated_at = NOW() WHERE id = ANY($1::uuid[])", [ids, newPosition], client);
      return { count: ids.length, newPosition };
    });
    revalidatePath("/timesheet/import");
    if (!changed) return { error: "Danh sách vừa thay đổi, chưa đổi ai. Hãy xem lại rồi thử lại." };
    const left = userIds.length - changed.count;
    return {
      success: `Đã đổi Chức vụ của ${changed.count} người thành “${changed.newPosition}”.${left > 0 ? ` Bỏ qua ${left} người vừa thay đổi.` : ""}`,
    };
  } catch (error) {
    return logAndExplain("Apply Section", error);
  }
}

/** Lấy bảng công mới nhất từ Google Sheet ngay, không đợi tới giờ. */
export async function syncTimesheetNowAction(): Promise<TimesheetActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  try {
    const sync = await getTimesheetSync();
    if (!sync?.file_id) return { error: "Chưa cài đặt link Google Sheet." };
    const { status, message } = await runTimesheetSync(sync.file_id);
    revalidatePath("/timesheet/import");
    return status === "OK" ? { success: `Đã đồng bộ. ${message}` } : { error: message };
  } catch (error) {
    return logAndExplain("Sync", error);
  }
}

/** Lưu link Google Sheet, giờ đồng bộ hằng ngày và bật/tắt. */
export async function saveTimesheetSyncAction(
  _prevState: TimesheetActionState | null,
  formData: FormData,
): Promise<TimesheetActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: "Bạn không có quyền đổi cài đặt đồng bộ." };

  const link = String(formData.get("link") ?? "").trim();
  const fileId = link ? parseSheetFileId(link) : null;
  if (link && !fileId) return { error: "Link Google Sheet không hợp lệ." };
  const runTime = String(formData.get("runTime") ?? "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(runTime)) return { error: "Giờ đồng bộ không hợp lệ." };
  const enabled = formData.get("enabled") === "true";
  if (enabled && !fileId) return { error: "Hãy nhập link Google Sheet trước khi bật đồng bộ." };

  try {
    await saveTimesheetSync({ enabled, fileId, runTime }, user.id);
    revalidatePath("/timesheet/import");
    return { success: enabled ? `Đã lưu. Tự đồng bộ lúc ${runTime} hằng ngày.` : "Đã lưu. Đồng bộ tự động đang tắt." };
  } catch (error) {
    return logAndExplain("Save Sync Settings", error);
  }
}
