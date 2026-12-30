"use server";

import { revalidatePath } from "next/cache";
import { canManageHr } from "@/lib/auth/admin-account";
import { requireAuth } from "@/lib/auth/permissions";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import { isUuid } from "@/lib/validation/uuid";
import { addNote, deleteNote, markNoteReviewed } from "./notes-store";
import { behaviorSettingsSchema, noteSchema } from "./schemas";
import { DEFAULT_BEHAVIOR_SETTINGS, type BehaviorSettings } from "./settings";
import { saveBehaviorSettings, setAttendanceExemption } from "./settings-store";

export type BehaviorActionState = { success?: string; error?: string };

const NO_PERMISSION = "Chỉ Admin được làm việc này.";
const NOTE_GONE = "Ghi chú này không còn. Hãy tải lại trang.";

async function currentAdmin() {
  const user = await requireAuth();
  return canManageHr(user) ? user : null;
}

/** Ghi dữ liệu rồi làm mới các trang đánh giá; lỗi máy chủ chỉ ghi log, không lộ ra ngoài. */
async function save(run: () => Promise<BehaviorActionState>): Promise<BehaviorActionState> {
  try {
    const state = await run();
    if (state.success) revalidatePath("/admin/behavior", "layout");
    return state;
  } catch (error) {
    console.error("[Behavior Action Error]", error instanceof Error ? error.message : error);
    return { error: "Không thể lưu lúc này. Vui lòng thử lại sau." };
  }
}

async function saveSettings(settings: BehaviorSettings, actorId: string, success: string) {
  return save(async () => {
    await saveBehaviorSettings(settings, actorId);
    return { success };
  });
}

export async function saveBehaviorSettingsAction(
  _previous: BehaviorActionState,
  formData: FormData,
): Promise<BehaviorActionState> {
  const admin = await currentAdmin();
  if (!admin) return { error: NO_PERMISSION };
  // Ô đánh dấu là "đang bật"; cài đặt thì lưu những gì bị tắt.
  const enabled = new Set(formData.getAll("enabledSignals"));
  const compared = new Set(formData.getAll("comparedSections"));
  const parsed = behaviorSettingsSchema.safeParse({
    ...Object.fromEntries(
      ["watchThreshold", "attentionThreshold", "startTime", "endTime", "graceMinutes", "praiseMonths"].map((name) => [
        name,
        // Ô số bỏ trống không được hiểu thành 0.
        formData.get(name) || undefined,
      ]),
    ),
    disabledSignals: formData.getAll("signals").filter((kind) => !enabled.has(kind)),
    excludedSections: formData.getAll("sections").filter((name) => !compared.has(name)),
    monthlySummary: formData.has("monthlySummary"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Cài đặt không hợp lệ." };
  return saveSettings(parsed.data, admin.id, "Đã lưu cài đặt. Các mức được tính lại theo cài đặt mới.");
}

export async function resetBehaviorSettingsAction(): Promise<BehaviorActionState> {
  const admin = await currentAdmin();
  if (!admin) return { error: NO_PERMISSION };
  return saveSettings(DEFAULT_BEHAVIOR_SETTINGS, admin.id, "Đã trở về cài đặt mặc định.");
}

export async function setAttendanceExemptionAction(
  _previous: BehaviorActionState,
  formData: FormData,
): Promise<BehaviorActionState> {
  const admin = await currentAdmin();
  if (!admin) return { error: NO_PERMISSION };
  const userId = formData.get("userId");
  if (!isUuid(userId)) return { error: "Không tìm thấy nhân viên." };
  const exempt = formData.get("exempt") === "true";
  return save(async () => {
    await setAttendanceExemption(userId, exempt, admin.id);
    return { success: exempt ? "Đã ngừng đối chiếu giờ chấm công của người này." : "Đã đối chiếu lại giờ chấm công." };
  });
}

export async function addBehaviorNoteAction(
  _previous: BehaviorActionState,
  formData: FormData,
): Promise<BehaviorActionState> {
  const admin = await currentAdmin();
  if (!admin) return { error: NO_PERMISSION };
  const parsed = noteSchema(getVietnamDateOnly()).safeParse({
    userId: formData.get("userId"),
    talkedOn: formData.get("talkedOn"),
    reason: formData.get("reason"),
    reviewOn: formData.get("reviewOn") || null,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ghi chú không hợp lệ." };
  return save(async () =>
    (await addNote(parsed.data, admin.id)) ? { success: "Đã lưu ghi chú." } : { error: "Không tìm thấy nhân viên." },
  );
}

export async function reviewBehaviorNoteAction(
  _previous: BehaviorActionState,
  formData: FormData,
): Promise<BehaviorActionState> {
  if (!(await currentAdmin())) return { error: NO_PERMISSION };
  const id = formData.get("id");
  if (!isUuid(id)) return { error: NOTE_GONE };
  return save(async () => ((await markNoteReviewed(id)) ? { success: "Đã đánh dấu xem lại." } : { error: NOTE_GONE }));
}

export async function deleteBehaviorNoteAction(
  _previous: BehaviorActionState,
  formData: FormData,
): Promise<BehaviorActionState> {
  if (!(await currentAdmin())) return { error: NO_PERMISSION };
  const id = formData.get("id");
  if (!isUuid(id)) return { error: NOTE_GONE };
  return save(async () => ((await deleteNote(id)) ? { success: "Đã xóa ghi chú." } : { error: NOTE_GONE }));
}
