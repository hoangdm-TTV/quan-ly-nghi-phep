"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canManageHr } from "@/lib/auth/admin-account";
import { requireAuth } from "@/lib/auth/permissions";
import { LAST_REMINDER_HOUR } from "./rules";
import { saveReminderSettings } from "./store";

export type ReminderActionState = { success?: string; error?: string };

const schema = z.object({
  enabled: z.boolean(),
  // Chuỗi chữ số, để ô bỏ trống không bị hiểu thành 0 giờ.
  hour: z.string().regex(/^\d{1,2}$/).transform(Number).refine((hour) => hour < LAST_REMINDER_HOUR),
});

export async function saveReminderSettingsAction(
  _previous: ReminderActionState,
  formData: FormData,
): Promise<ReminderActionState> {
  const user = await requireAuth();
  if (!canManageHr(user)) return { error: "Chỉ Admin được làm việc này." };
  const parsed = schema.safeParse({ enabled: formData.has("enabled"), hour: formData.get("hour") });
  if (!parsed.success) return { error: `Hãy chọn giờ nhắc từ 0 đến ${LAST_REMINDER_HOUR - 1} giờ.` };
  try {
    await saveReminderSettings(parsed.data, user.id);
  } catch (error) {
    console.error("[Reminder Settings Error]", error instanceof Error ? error.message : error);
    return { error: "Không thể lưu lúc này. Vui lòng thử lại sau." };
  }
  revalidatePath("/admin/reminders");
  return { success: parsed.data.enabled ? `Đã lưu: tự nhắc mỗi ngày từ ${parsed.data.hour} giờ.` : "Đã tắt tự nhắc đơn." };
}
