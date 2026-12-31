import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { query } from "@/lib/db/pool";
import { isUuid } from "@/lib/validation/uuid";
import { guardMutationRequest } from "@/lib/http/request-guard";

/** Đánh dấu đã đọc. Danh sách thông báo nằm trong `/api/updates`. */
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
