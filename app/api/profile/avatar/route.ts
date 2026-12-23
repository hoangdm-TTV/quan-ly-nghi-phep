import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { query } from "@/lib/db/pool";

export const dynamic = "force-dynamic";

/**
 * Ảnh đại diện của người dùng hiện tại.
 * Client gọi kèm `?u=<userId>` để URL cache khác nhau giữa các tài khoản trên
 * cùng trình duyệt; ETag theo `avatar_updated_at` nên tải lại chỉ tốn 304.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const requestedUserId = request.nextUrl.searchParams.get("u");
  if (requestedUserId && requestedUserId !== user.id) {
    return new NextResponse(null, { status: 404 });
  }

  const cacheHeaders = {
    // Trình duyệt dùng lại ảnh trong 1 giờ, sau đó hỏi lại bằng ETag (304).
    "Cache-Control": "private, max-age=3600",
    Vary: "Cookie",
  };

  const versionResult = await query<{ version: string | null }>(
    `SELECT (EXTRACT(EPOCH FROM avatar_updated_at) * 1000)::bigint::text AS version
       FROM users
      WHERE id = $1 AND is_active = TRUE AND avatar_data IS NOT NULL
      LIMIT 1`,
    [user.id],
  );
  const row = versionResult.rows[0];
  if (!row) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const etag = `"avatar-${user.id}-${row.version ?? "0"}"`;
  if (request.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: { ...cacheHeaders, ETag: etag },
    });
  }

  const result = await query<{ avatar_data: Buffer; avatar_mime_type: string }>(
    `SELECT avatar_data, avatar_mime_type
       FROM users
      WHERE id = $1 AND is_active = TRUE AND avatar_data IS NOT NULL
      LIMIT 1`,
    [user.id],
  );
  const avatar = result.rows[0];
  if (!avatar) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(avatar.avatar_data), {
    headers: {
      ...cacheHeaders,
      ETag: etag,
      "Content-Type": avatar.avatar_mime_type,
      "Content-Length": String(avatar.avatar_data.length),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
