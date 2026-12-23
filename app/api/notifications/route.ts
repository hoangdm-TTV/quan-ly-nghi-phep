import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { query } from "@/lib/db/pool";
import { isUuid } from "@/lib/validation/uuid";
import { guardMutationRequest } from "@/lib/http/request-guard";

export async function GET() {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [result, unreadResult] = await Promise.all([
    query<{
      id: string;
      type: string;
      title: string;
      body: string;
      url: string | null;
      read_at: string | null;
      created_at: string;
    }>(
      `SELECT id, type, title, body, url, read_at, created_at
         FROM notifications
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 30`,
      [user.id],
    ),
    // Đếm toàn bộ tin chưa đọc (không chỉ trong 30 tin mới nhất đang hiển thị).
    query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
         FROM notifications
        WHERE user_id = $1 AND read_at IS NULL`,
      [user.id],
    ),
  ]);
  const unread = Number(unreadResult.rows[0]?.count || 0);
  return NextResponse.json({ notifications: result.rows, unread });
}

export async function PATCH(request: NextRequest) {
  const guard = await guardMutationRequest(request, { maxBytes: 4 * 1024 });
  if ("response" in guard) return guard.response;
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (guard.body ?? {}) as { all?: unknown; id?: unknown };
  if (body?.all === true) {
    await query(
      "UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE user_id = $1",
      [user.id],
    );
  } else if (isUuid(body?.id)) {
    await query(
      "UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE id = $1 AND user_id = $2",
      [body.id, user.id],
    );
  } else {
    return NextResponse.json({ error: "Thiếu id thông báo." }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}
