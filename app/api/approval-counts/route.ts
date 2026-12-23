import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { getApprovalCounts } from "@/lib/dashboard/approval-counts";

export const dynamic = "force-dynamic";

/** Endpoint nhẹ cho badge: client so sánh để quyết định có refresh trang hay không. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const counts = await getApprovalCounts(user);
  return NextResponse.json(counts, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
