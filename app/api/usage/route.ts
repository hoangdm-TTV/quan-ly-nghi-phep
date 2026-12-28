import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { usageEventSchema } from "@/lib/usage/events";
import { recordUsageEvent } from "@/lib/usage/store";

/** Ghi số liệu ẩn danh. Đăng nhập chỉ để chặn người ngoài gửi rác, không lưu là ai. */
export async function POST(request: Request) {
  if (!(await getCurrentUser())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = usageEventSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }
  try {
    await recordUsageEvent(parsed.data);
  } catch (error) {
    // Số liệu phụ: chưa chạy migration 026 cũng không được ảnh hưởng tới việc gửi đơn.
    console.error("[Usage Event Error]", error);
  }
  return new NextResponse(null, { status: 204 });
}
