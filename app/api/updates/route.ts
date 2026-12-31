import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { getUpdates } from "@/lib/dashboard/updates";

export const dynamic = "force-dynamic";

/** Lượt hỏi nền duy nhất của tab đang mở; `seen` là phiên bản thông báo tab đang giữ. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const updates = await getUpdates(user, request.nextUrl.searchParams.get("seen"));
  return NextResponse.json(updates, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
