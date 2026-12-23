import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/permissions";
import { query } from "@/lib/db/pool";
import { guardMutationRequest } from "@/lib/http/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  logId: z.string().uuid(),
  /** 1 = đúng/hữu ích, -1 = sai/chưa tốt, 0 = bỏ đánh giá */
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)]),
});

/** Người dùng chấm câu trả lời AI của chính mình (dùng đo độ chính xác ở trang Giám sát AI). */
export async function POST(request: Request) {
  const guard = await guardMutationRequest(request, { maxBytes: 4 * 1024 });
  if ("response" in guard) return guard.response;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Phiên đăng nhập hết hạn." }, { status: 401 });

  const parsed = schema.safeParse(guard.body);
  if (!parsed.success) return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });

  const { logId, value } = parsed.data;
  try {
    const result = await query(
      `UPDATE ai_chat_logs
          SET feedback = $3, feedback_at = CASE WHEN $3::smallint IS NULL THEN NULL ELSE NOW() END
        WHERE id = $1 AND user_id = $2`,
      [logId, user.id, value === 0 ? null : value],
    );
    if (!result.rowCount) return NextResponse.json({ error: "Không tìm thấy câu trả lời." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[Assistant] Feedback failed", { message: error instanceof Error ? error.message : String(error) });
    return NextResponse.json({ error: "Không lưu được đánh giá." }, { status: 503 });
  }
}
