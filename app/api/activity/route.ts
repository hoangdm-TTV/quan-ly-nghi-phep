import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/permissions";
import { guardMutationRequest } from "@/lib/http/request-guard";
import { ACTIVITY_SECTIONS } from "@/lib/activity/sections";
import { recordActivityDay } from "@/lib/activity/store";

const bodySchema = z.object({ section: z.enum(ACTIVITY_SECTIONS) }).strict();

/** Ghi "hôm nay người đang đăng nhập có mở mục này". Người và ngày do máy chủ tự lấy. */
export async function POST(request: Request) {
  const guarded = await guardMutationRequest(request, { maxBytes: 1024 });
  if ("response" in guarded) return guarded.response;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(guarded.body);
  if (!parsed.success) return NextResponse.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  try {
    await recordActivityDay(user.id, parsed.data.section);
  } catch (error) {
    // Số liệu phụ: chưa chạy migration 027 cũng không được ảnh hưởng tới người dùng.
    console.error("[Activity Error]", error);
    return NextResponse.json({ error: "Chưa ghi được." }, { status: 503 });
  }
  return new NextResponse(null, { status: 204 });
}
