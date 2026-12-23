import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/permissions";
import { canManageHr } from "@/lib/auth/admin-account";
import { MODEL_NAME_PATTERN, REASONING_EFFORTS } from "@/lib/assistant/ai-settings";
import { callModel, resolveBaseUrl } from "@/lib/assistant/gemini-client";
import { guardMutationRequest } from "@/lib/http/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  model: z.string().trim().regex(MODEL_NAME_PATTERN),
  reasoningEffort: z.enum(REASONING_EFFORTS),
});

/** Nút "Thử model": gửi 1 câu mẫu (không chứa dữ liệu người dùng) để xem model chạy được không và mất bao lâu. */
export async function POST(request: Request) {
  const guard = await guardMutationRequest(request, { maxBytes: 4 * 1024 });
  if ("response" in guard) return guard.response;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Phiên đăng nhập hết hạn." }, { status: 401 });
  if (!canManageHr(user)) return NextResponse.json({ error: "Không có quyền." }, { status: 403 });

  const parsed = schema.safeParse(guard.body);
  if (!parsed.success) return NextResponse.json({ error: "Tên model không hợp lệ." }, { status: 400 });

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Máy chủ chưa có AI_API_KEY trong .env." }, { status: 503 });

  const startedAt = Date.now();
  const outcome = await callModel({
    baseUrl: resolveBaseUrl(),
    apiKey,
    model: parsed.data.model,
    reasoningEffort: parsed.data.reasoningEffort,
    timeoutMs: 30_000,
    maxTokens: 256,
    messages: [
      { role: "system", content: "Đây là kiểm tra kết nối. Chỉ trả lời đúng một câu tiếng Việt ngắn." },
      { role: "user", content: "Hãy chào bằng một câu ngắn và cho biết bạn sẵn sàng." },
    ],
  });
  const ms = Date.now() - startedAt;
  if (outcome.ok) return NextResponse.json({ ok: true, ms, sample: outcome.answer.slice(0, 200) });
  return NextResponse.json({ ok: false, ms, reason: outcome.reason, status: outcome.status ?? null, detail: outcome.detail?.slice(0, 200) ?? null });
}
