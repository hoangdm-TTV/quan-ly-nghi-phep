import { getCurrentUser } from "@/lib/auth/permissions";
import { lookupAddress } from "@/lib/hourly-checks/address-lookup";
import { getOwnHourlyMember } from "@/lib/hourly-checks/queries";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Tên đường, phường, tỉnh của một tọa độ, để in lên ảnh chấm công. Chỉ cho người phải chấm theo giờ. */
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401, headers });
  if (!(await getOwnHourlyMember(user.id))) return new Response("Forbidden", { status: 403, headers });
  const params = new URL(request.url).searchParams;
  const latitude = Number(params.get("lat") || NaN);
  const longitude = Number(params.get("lon") || NaN);
  if (!(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) return new Response("Bad request", { status: 400, headers });
  return Response.json({ address: await lookupAddress(latitude, longitude) }, { headers });
}
