import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/permissions";
import {
  isAllowedPushEndpoint,
  removePushSubscription,
  savePushSubscription,
} from "@/lib/notifications/web-push-service";
import { guardMutationRequest } from "@/lib/http/request-guard";

const subscriptionSchema = z.object({
  // Chỉ nhận endpoint của dịch vụ push thật (chặn SSRF tới mạng nội bộ).
  endpoint: z
    .string()
    .url()
    .max(2048)
    .refine(isAllowedPushEndpoint, "Dịch vụ push không được hỗ trợ."),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

export async function POST(request: NextRequest) {
  const guard = await guardMutationRequest(request, { maxBytes: 8 * 1024 });
  if ("response" in guard) return guard.response;
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json(
      { error: "Vui lòng đăng nhập lại." },
      { status: 401 },
    );

  const parsed = subscriptionSchema.safeParse(guard.body);
  if (!parsed.success)
    return NextResponse.json(
      { error: "Thông tin thiết bị không hợp lệ." },
      { status: 400 },
    );

  await savePushSubscription(user.id, parsed.data);
  return NextResponse.json({ success: true });
}

export async function DELETE(request: NextRequest) {
  const guard = await guardMutationRequest(request, { maxBytes: 8 * 1024 });
  if ("response" in guard) return guard.response;
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json(
      { error: "Vui lòng đăng nhập lại." },
      { status: 401 },
    );

  const body = z
    .object({ endpoint: z.string().url().max(2048) })
    .safeParse(guard.body);
  if (!body.success)
    return NextResponse.json(
      { error: "Thiếu thông tin thiết bị." },
      { status: 400 },
    );

  await removePushSubscription(user.id, body.data.endpoint);
  return NextResponse.json({ success: true });
}
