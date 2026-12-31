"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { formatIsoDateVN } from "@/lib/date-time";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import type { PoolClient } from "pg";
import { getPhotoConsent } from "@/lib/photos/queries";
import { CONSENT_REQUIRED } from "@/lib/photos/rules";
import { getAttendanceMonths, getCompanyAttendance } from "@/lib/timesheet/attendance";
import { getSheetHourlyGroups } from "@/lib/timesheet/tabs";
import { isRealDate } from "@/lib/validation/date";
import { isUuid } from "@/lib/validation/uuid";
import { getHourlyMemberList, isHourlyMemberOn } from "./queries";
import { clockLabel, HOURLY_GROUPS, slotStatus } from "./rules";
import { readCheck, saveCheck } from "./submit";

export type HourlyActionState = { success?: string; error?: string };

const NO_PERMISSION = "Bạn không có quyền quản lý chấm công theo giờ.";
const TRY_LATER = "Không thể thực hiện lúc này. Vui lòng thử lại sau.";
const UNIQUE_VIOLATION = "23505";

function logError(action: string, error: unknown) {
  console.error(`[${action} Hourly Check Error]`, error instanceof Error ? error.message : error);
}

const vietnamTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
function localParts(at: Date) {
  const parts = Object.fromEntries(vietnamTime.formatToParts(at).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

/** Chấm công theo giờ bằng ảnh chụp trong ứng dụng hoặc ảnh Timemark. */
export async function submitHourlyCheckAction(formData: FormData): Promise<HourlyActionState> {
  const user = await requireAuth();
  const now = new Date();
  try {
    if (!(await isHourlyMemberOn(user.id, localParts(now).date))) {
      return { error: "Hôm nay bạn không thuộc danh sách chấm công theo giờ." };
    }
    if (!(await getPhotoConsent(user.id))) return { error: CONSENT_REQUIRED };
    const check = await readCheck(formData, now);
    if ("error" in check) return check;
    const { date, hour, minute } = localParts(check.takenAt);
    if (!(await isHourlyMemberOn(user.id, date))) {
      return { error: `Ngày ${formatIsoDateVN(date)} bạn chưa phải chấm công theo giờ trên ứng dụng.` };
    }
    if (!(await saveCheck(user.id, check))) return { error: `Khung giờ ${hour}h đã được chấm rồi.` };
    revalidatePath("/hourly-check");
    revalidatePath("/");
    const late = slotStatus(minute) === "LATE" ? " Lần này bị tính là chấm muộn." : "";
    return { success: `Đã chấm khung giờ ${hour}h lúc ${clockLabel(hour, minute)}.${late}` };
  } catch (error) {
    // Hai lần gửi cùng một ảnh chạy song song.
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) return { error: "Ảnh này đã dùng để chấm công rồi." };
    logError("Submit", error);
    return { error: "Chưa gửi được ảnh. Vui lòng thử lại." };
  }
}

const isoDate = z.string().refine(isRealDate);
const memberSchema = z.object({
  userId: z.string().refine(isUuid, "Hãy chọn nhân viên."),
  hours: z.array(z.coerce.number().int().min(0).max(23)).min(1, "Hãy chọn ít nhất một giờ phải chấm."),
  startsOn: isoDate,
  autoDeduct: z.boolean(),
});
type MemberInput = z.infer<typeof memberSchema>;

/** Dòng `m` của người chưa bắt đầu chấm; $1 là hôm nay. Dòng nối tiếp ngay sau dòng cũ là đổi giờ chấm, không phải bắt đầu. */
const NOT_STARTED = `m.starts_on > $1::date AND NOT EXISTS (
  SELECT 1 FROM hourly_check_members p WHERE p.user_id = m.user_id AND p.ends_on = m.starts_on - 1)`;

/**
 * Áp dụng cài đặt mới từ ngày `from`; các ngày trước đó giữ cài đặt cũ, trừ khi người đó chưa bắt đầu chấm. `member` null: thôi áp dụng.
 */
async function replaceMember(userId: string, from: string, member: Omit<MemberInput, "userId" | "startsOn"> | null, adminId: string) {
  await withTransaction(async (client) => {
    await query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId], client);
    await query(
      `DELETE FROM hourly_check_members m WHERE m.user_id = $2 AND (m.starts_on >= $3::date OR (${NOT_STARTED}))`,
      [getVietnamCurrentDate(), userId, from],
      client,
    );
    await query(
      `UPDATE hourly_check_members SET ends_on = $2::date - 1
        WHERE user_id = $1 AND (ends_on IS NULL OR ends_on >= $2::date)`,
      [userId, from],
      client,
    );
    if (!member) return;
    await query(
      `INSERT INTO hourly_check_members (user_id, starts_on, required_hours, auto_deduct, created_by)
       VALUES ($1, $2::date, $3::smallint[], $4, $5)`,
      [userId, from, [...new Set(member.hours)].sort((a, b) => a - b), member.autoDeduct, adminId],
      client,
    );
  });
}

/**
 * Dời ngày bắt đầu của cài đặt đang mở, giữ nguyên giờ chấm. Cài đặt liền trước (nếu có) kéo dài hoặc rút ngắn theo.
 * Trả về false khi người đó không có cài đặt đang mở.
 */
async function moveStart(userId: string, startsOn: string, client: PoolClient): Promise<boolean> {
  await query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId], client);
  const open = await query<{ starts_on: string }>(
    "SELECT starts_on::text FROM hourly_check_members WHERE user_id = $1 AND ends_on IS NULL",
    [userId],
    client,
  );
  if (!open.rows.length) return false;
  await query(
    "DELETE FROM hourly_check_members WHERE user_id = $1 AND ends_on IS NOT NULL AND starts_on >= $2::date",
    [userId, startsOn],
    client,
  );
  await query(
    `UPDATE hourly_check_members SET ends_on = $2::date - 1
      WHERE user_id = $1 AND (ends_on >= $2::date OR ends_on = $3::date - 1)`,
    [userId, startsOn, open.rows[0].starts_on],
    client,
  );
  await query("UPDATE hourly_check_members SET starts_on = $2::date WHERE user_id = $1 AND ends_on IS NULL", [userId, startsOn], client);
  return true;
}

function revalidateAdmin() {
  revalidatePath("/timesheet/hourly");
}

export async function saveHourlyMemberAction(_prev: HourlyActionState | null, formData: FormData): Promise<HourlyActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const parsed = memberSchema.safeParse({
    userId: formData.get("userId"),
    hours: formData.getAll("hours"),
    startsOn: formData.get("startsOn"),
    autoDeduct: formData.get("autoDeduct") === "on",
  });
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    return { error: path[0] === "startsOn" ? "Hãy chọn ngày bắt đầu." : message };
  }
  const { userId, startsOn, ...member } = parsed.data;
  try {
    await replaceMember(userId, startsOn, member, user.id);
    revalidateAdmin();
    return { success: `Đã lưu, áp dụng từ ${formatIsoDateVN(startsOn)}.` };
  } catch (cause) {
    logError("Save Member", cause);
    return { error: TRY_LATER };
  }
}

/** Đổi ngày bắt đầu một lượt cho mọi người chưa bắt đầu chấm; giờ chấm giữ nguyên. */
export async function rescheduleHourlyMembersAction(_prev: HourlyActionState | null, formData: FormData): Promise<HourlyActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const startsOn = isoDate.safeParse(formData.get("startsOn"));
  if (!startsOn.success) return { error: "Hãy chọn ngày bắt đầu." };
  try {
    const moved = await withTransaction(async (client) => {
      const waiting = await query<{ user_id: string }>(
        `SELECT m.user_id FROM hourly_check_members m WHERE m.ends_on IS NULL AND ${NOT_STARTED} ORDER BY m.user_id`,
        [getVietnamCurrentDate()],
        client,
      );
      for (const { user_id } of waiting.rows) await moveStart(user_id, startsOn.data, client);
      return waiting.rows.length;
    });
    revalidateAdmin();
    if (!moved) return { error: "Mọi người trong danh sách đều đã bắt đầu chấm." };
    return { success: `Đã đổi ngày áp dụng của ${moved} người sang ${formatIsoDateVN(startsOn.data)}.` };
  } catch (cause) {
    logError("Reschedule Members", cause);
    return { error: TRY_LATER };
  }
}

/** Đổi ngày bắt đầu của một người, kể cả khi đã bắt đầu chấm; giờ chấm giữ nguyên. */
export async function moveHourlyMemberAction(_prev: HourlyActionState | null, formData: FormData): Promise<HourlyActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const userId = formData.get("userId");
  if (!isUuid(userId)) return { error: "Nhân viên không hợp lệ." };
  const startsOn = isoDate.safeParse(formData.get("startsOn"));
  if (!startsOn.success) return { error: "Hãy chọn ngày bắt đầu." };
  try {
    const moved = await withTransaction((client) => moveStart(userId, startsOn.data, client));
    revalidateAdmin();
    if (!moved) return { error: "Nhân viên không còn trong danh sách. Hãy tải lại trang." };
    return { success: `Đã đổi ngày bắt đầu sang ${formatIsoDateVN(startsOn.data)}.` };
  } catch (cause) {
    logError("Move Member", cause);
    return { error: TRY_LATER };
  }
}

export async function removeHourlyMemberAction(_prev: HourlyActionState | null, formData: FormData): Promise<HourlyActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const userId = formData.get("userId");
  if (!isUuid(userId)) return { error: "Nhân viên không hợp lệ." };
  try {
    await replaceMember(userId, getVietnamCurrentDate(), null, user.id);
    revalidateAdmin();
    return { success: "Đã bỏ khỏi danh sách từ hôm nay. Các ngày trước vẫn giữ nguyên." };
  } catch (cause) {
    logError("Remove Member", cause);
    return { error: TRY_LATER };
  }
}

/** Thêm một lượt những người đang có trong sheet chấm theo tiếng, giờ chấm theo mẫu của nhóm. Ai có rồi thì giữ nguyên. */
export async function importHourlyMembersAction(_prev: HourlyActionState | null, formData: FormData): Promise<HourlyActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const startsOn = isoDate.safeParse(formData.get("startsOn"));
  if (!startsOn.success) return { error: "Hãy chọn ngày bắt đầu." };
  try {
    const month = (await getAttendanceMonths())[0]?.month;
    const people = month ? await getCompanyAttendance(month) : [];
    const groups = month ? await getSheetHourlyGroups(people, month) : new Map();
    const existing = new Set((await getHourlyMemberList()).map((member) => member.user_id));
    let added = 0;
    const unlinked: string[] = [];
    for (const person of people) {
      const group = groups.get(person.id);
      if (!group) continue;
      if (!person.user_id) unlinked.push(person.employee_name);
      else if (!existing.has(person.user_id)) {
        const { hours, autoDeduct } = HOURLY_GROUPS[group as keyof typeof HOURLY_GROUPS];
        await replaceMember(person.user_id, startsOn.data, { hours, autoDeduct }, user.id);
        existing.add(person.user_id);
        added += 1;
      }
    }
    if (!groups.size) return { error: "Không thấy ai trong các sheet chấm theo tiếng. Hãy đồng bộ Google Sheet trước." };
    revalidateAdmin();
    const skipped = unlinked.length ? ` Chưa có tài khoản nên bỏ qua: ${unlinked.join(", ")}.` : "";
    return { success: `Đã thêm ${added} người, áp dụng từ ${formatIsoDateVN(startsOn.data)}.${skipped}` };
  } catch (cause) {
    logError("Import Members", cause);
    return { error: TRY_LATER };
  }
}

/**
 * Admin xóa một lần chấm (ảnh thử, chấm nhầm): không tính công nữa, nhưng chuyển sang `hourly_deleted_checks` cả ảnh để còn
 * đối chiếu khi khiếu nại. Nhật ký giữ mã ảnh để ảnh đó không dùng lại được (xem `isPhotoUsed`).
 */
export async function deleteHourlyCheckAction(_prev: HourlyActionState | null, formData: FormData): Promise<HourlyActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const id = formData.get("id");
  const takenAt = z.iso.datetime().safeParse(formData.get("takenAt"));
  if (!isUuid(id) || !takenAt.success) return { error: "Lần chấm không hợp lệ." };
  try {
    // Một câu lệnh: chuyển bảng và ghi nhật ký cùng thành công hoặc cùng không.
    // So cả giờ chụp: ảnh chụp sớm hơn gửi lên sau sẽ thay ảnh cũ trong cùng một dòng, không được xóa nhầm ảnh Admin chưa xem.
    const result = await query(
      `WITH deleted AS (
         DELETE FROM hourly_checks WHERE id = $2 AND taken_at = $3::timestamptz RETURNING *
       ), kept AS (
         INSERT INTO hourly_deleted_checks (id, user_id, work_date, hour, taken_at, time_source, latitude, longitude, accuracy_m,
                                            photo_data, photo_type, photo_hash, created_at, deleted_by)
         SELECT id, user_id, work_date, hour, taken_at, time_source, latitude, longitude, accuracy_m,
                photo_data, photo_type, photo_hash, created_at, $1 FROM deleted
         RETURNING id, user_id, work_date, hour, taken_at, time_source, photo_hash
       )
       INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, before_data)
       SELECT $1, 'DELETE_HOURLY_CHECK', 'HOURLY_CHECK', id, to_jsonb(kept) FROM kept`,
      [user.id, id, takenAt.data],
    );
    const isReplaced = !result.rowCount && (await query("SELECT 1 FROM hourly_checks WHERE id = $1", [id])).rows.length > 0;
    revalidateAdmin();
    revalidatePath("/hourly-check");
    revalidatePath("/");
    if (isReplaced) return { error: "Lần chấm này vừa được thay bằng ảnh chụp sớm hơn nên chưa xóa. Hãy đóng khung này rồi mở lại để xem ảnh mới." };
    return result.rowCount
      ? { success: "Đã xóa lần chấm. Ảnh vẫn được giữ để đối chiếu." }
      : { error: "Lần chấm này đã được xóa trước đó." };
  } catch (cause) {
    logError("Delete Check", cause);
    return { error: TRY_LATER };
  }
}

const adjustmentSchema = z.object({
  userId: z.string().refine(isUuid),
  date: isoDate,
  /** Trống: bỏ số đã sửa, quay về số ứng dụng tính. */
  hours: z.union([z.literal(""), z.coerce.number().min(0).max(12).multipleOf(0.5)]),
  note: z.string().trim().max(300, "Ghi chú tối đa 300 ký tự."),
});

/** Admin sửa số giờ công bị trừ của một người trong một ngày. */
export async function saveHourlyAdjustmentAction(_prev: HourlyActionState | null, formData: FormData): Promise<HourlyActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const parsed = adjustmentSchema.safeParse({
    userId: formData.get("userId"),
    date: formData.get("date"),
    hours: formData.get("hours"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].path[0] === "note" ? parsed.error.issues[0].message : "Số giờ trừ từ 0 đến 12, tính theo nửa giờ." };
  }
  const { userId, date, hours, note } = parsed.data;
  try {
    if (hours === "") {
      await query("DELETE FROM hourly_check_adjustments WHERE user_id = $1 AND work_date = $2::date", [userId, date]);
    } else {
      if (!(await isHourlyMemberOn(userId, date))) return { error: "Ngày này nhân viên không phải chấm công theo giờ." };
      await query(
        `INSERT INTO hourly_check_adjustments (user_id, work_date, deducted_hours, note, updated_by)
         VALUES ($1, $2::date, $3, $4, $5)
         ON CONFLICT (user_id, work_date) DO UPDATE
            SET deducted_hours = EXCLUDED.deducted_hours, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
        [userId, date, hours, note, user.id],
      );
    }
    revalidateAdmin();
    return { success: hours === "" ? "Đã quay về số ứng dụng tính." : "Đã lưu số giờ trừ." };
  } catch (cause) {
    logError("Save Adjustment", cause);
    return { error: TRY_LATER };
  }
}
