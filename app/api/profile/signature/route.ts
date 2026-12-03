import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { getUserSignature } from "@/lib/signatures/server";

export const dynamic = "force-dynamic";

/** Chữ ký mẫu của chính người đang đăng nhập, dùng cho ô ký trên các form. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });

  try {
    const signature = await getUserSignature(user.id);
    return NextResponse.json(
      { signature },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch {
    return new NextResponse(null, { status: 500 });
  }
}
