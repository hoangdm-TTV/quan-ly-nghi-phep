"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { query } from "@/lib/db/pool";
import { isUuid } from "@/lib/validation/uuid";
import { PHOTO_NOTICE_VERSION } from "./rules";

export type PhotoActionState = { success?: string; error?: string };

const NO_PERMISSION = "Bạn không có quyền giữ ảnh của nhân viên.";
const TRY_LATER = "Không thể thực hiện lúc này. Vui lòng thử lại sau.";
const HOLDS_PATH = "/timesheet/hourly";

function logError(action: string, error: unknown) {
  console.error(`[${action} Photo Error]`, error instanceof Error ? error.message : error);
}

/** Nhân viên đồng ý cho dùng ảnh và vị trí, đúng bản thông báo đang hiện trên màn hình. */
export async function agreePhotoNoticeAction(_prev: PhotoActionState, formData: FormData): Promise<PhotoActionState> {
  const user = await requireAuth();
  if (formData.get("version") !== String(PHOTO_NOTICE_VERSION)) {
    return { error: "Thông báo vừa được cập nhật. Hãy tải lại trang để đọc bản mới." };
  }
  try {
    await query(
      "INSERT INTO photo_consents (user_id, notice_version) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [user.id, PHOTO_NOTICE_VERSION],
    );
  } catch (cause) {
    logError("Agree", cause);
    return { error: TRY_LATER };
  }
  revalidatePath("/hourly-check");
  revalidatePath("/out-office/[id]", "page");
  return { success: "Đã ghi nhận." };
}

const holdSchema = z.object({
  userId: z.string().refine(isUuid, "Hãy chọn nhân viên."),
  reason: z.string().trim().min(1, "Hãy ghi lý do giữ ảnh.").max(300, "Lý do tối đa 300 ký tự."),
});

/** Admin giữ mọi ảnh của một người đang khiếu nại: quá hạn cũng không tự xóa. Đang giữ rồi thì chỉ đổi lý do. */
export async function holdPhotosAction(_prev: PhotoActionState, formData: FormData): Promise<PhotoActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const parsed = holdSchema.safeParse({ userId: formData.get("userId"), reason: formData.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await query(
      `WITH held AS (
         INSERT INTO photo_holds (user_id, reason, created_by) VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO UPDATE SET reason = EXCLUDED.reason
         RETURNING user_id, reason
       )
       INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_data)
       SELECT $3, 'HOLD_PHOTOS', 'USER', user_id, to_jsonb(held) FROM held`,
      [parsed.data.userId, parsed.data.reason, user.id],
    );
  } catch (cause) {
    logError("Hold", cause);
    return { error: TRY_LATER };
  }
  revalidatePath(HOLDS_PATH);
  return { success: "Đã giữ ảnh. Ảnh của người này không tự xóa cho tới khi bạn thôi giữ." };
}

/** Khiếu nại xong: ảnh trở lại thời hạn giữ bình thường, ảnh nào đã quá hạn thì bị xóa ở lần dọn tiếp theo. */
export async function releasePhotosAction(_prev: PhotoActionState, formData: FormData): Promise<PhotoActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const userId = formData.get("userId");
  if (!isUuid(userId)) return { error: "Nhân viên không hợp lệ." };
  try {
    await query(
      `WITH released AS (
         DELETE FROM photo_holds WHERE user_id = $1 RETURNING user_id, reason, created_by, created_at
       )
       INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, before_data)
       SELECT $2, 'RELEASE_PHOTOS', 'USER', user_id, to_jsonb(released) FROM released`,
      [userId, user.id],
    );
  } catch (cause) {
    logError("Release", cause);
    return { error: TRY_LATER };
  }
  revalidatePath(HOLDS_PATH);
  return { success: "Đã thôi giữ ảnh." };
}
