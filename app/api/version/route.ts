import { APP_VERSION } from "@/lib/app-version";

export const dynamic = "force-dynamic";

/** Mã bản build máy chủ đang chạy; không cần đăng nhập vì trang đăng nhập cũng hỏi. */
export function GET() {
  return Response.json({ version: APP_VERSION }, { headers: { "Cache-Control": "no-store" } });
}
