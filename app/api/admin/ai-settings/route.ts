import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { canManageHr } from "@/lib/auth/admin-account";
import { aiSettingsSchema, getAiSettings, resetAiSettings, saveAiSettings } from "@/lib/assistant/ai-settings";
import { guardMutationRequest } from "@/lib/http/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "Phiên đăng nhập hết hạn." }, { status: 401 }) };
  if (!canManageHr(user)) return { error: NextResponse.json({ error: "Chỉ Quản trị hệ thống được đổi cài đặt AI." }, { status: 403 }) };
  return { user };
}

/** Lưu cài đặt AI (áp dụng ngay cho câu hỏi tiếp theo). */
export async function PUT(request: Request) {
  const guard = await guardMutationRequest(request, { maxBytes: 64 * 1024 });
  if ("response" in guard) return guard.response;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const parsed = aiSettingsSchema.safeParse(guard.body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Cài đặt không hợp lệ." }, { status: 400 });
  }
  try {
    await saveAiSettings(parsed.data, auth.user.id);
    return NextResponse.json({ settings: await getAiSettings({ fresh: true }) });
  } catch {
    return NextResponse.json({ error: "Không lưu được. Kiểm tra đã chạy migrations/016_ai_chat_logs.sql chưa." }, { status: 503 });
  }
}

/** Khôi phục mặc định: xoá cài đặt trên web, dùng lại .env. */
export async function DELETE(request: Request) {
  const guard = await guardMutationRequest(request, { readBody: false });
  if ("response" in guard) return guard.response;
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  try {
    await resetAiSettings();
    return NextResponse.json({ settings: await getAiSettings({ fresh: true }) });
  } catch {
    return NextResponse.json({ error: "Không khôi phục được cài đặt." }, { status: 503 });
  }
}
