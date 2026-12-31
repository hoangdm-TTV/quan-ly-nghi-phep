import { getCurrentUser } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { getHourlyPhoto } from "@/lib/hourly-checks/queries";
import { isUuid } from "@/lib/validation/uuid";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

/** Ảnh chấm công theo giờ: chỉ người chấm và Admin xem được. */
export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401, headers: NO_STORE });
  const photo = isUuid(id) ? await getHourlyPhoto(id) : null;
  if (!photo?.photo_data || (photo.user_id !== user.id && !canAccessTimesheets(user))) {
    return new Response("Not found", { status: 404, headers: NO_STORE });
  }
  return new Response(new Uint8Array(photo.photo_data), {
    headers: {
      "Content-Type": photo.photo_type,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
