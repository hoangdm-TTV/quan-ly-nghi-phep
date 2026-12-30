import { getCurrentUser } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";

/** Giờ máy chủ, để in lên ảnh đúng giờ dù đồng hồ điện thoại sai. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (!(await getCurrentUser())) return new Response("Unauthorized", { status: 401, headers });
  return Response.json({ now: Date.now() }, { headers });
}
