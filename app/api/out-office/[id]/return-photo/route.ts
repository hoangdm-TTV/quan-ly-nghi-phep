import { pool } from "@/lib/db/pool";
import { getCurrentUser } from "@/lib/auth/permissions";
import { getSafeUserById } from "@/lib/db/queries/users";
import { fileNotFound, fileUnauthorized } from "@/lib/http/file-response";
import { isUuid } from "@/lib/validation/uuid";
import {
  getOutOfficeRequestById,
  getOutOfficeViewAccess,
} from "@/lib/out-office/queries";
import { RETURN_PHOTO_TYPES } from "@/lib/out-office/return-photo";

export const runtime = "nodejs";

/** Trả ảnh Timemark xác nhận về cho người có quyền xem đơn. */
export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const currentUser = await getCurrentUser();
  if (!currentUser) return fileUnauthorized();
  if (!isUuid(params.id)) return fileNotFound();

  const request = await getOutOfficeRequestById(params.id);
  if (!request?.has_return_photo) return fileNotFound();
  const applicant = await getSafeUserById(request.employee_id);
  if (!applicant) return fileNotFound();
  const { canView } = await getOutOfficeViewAccess(currentUser, request, applicant);
  if (!canView) return fileNotFound();

  const fileResult = await pool.query<{
    return_photo_data: Buffer | null;
    return_photo_type: string | null;
  }>(
    `SELECT return_photo_data, return_photo_type
       FROM out_office_requests
      WHERE id = $1
      LIMIT 1`,
    [params.id],
  );
  const row = fileResult.rows[0];
  const type = row?.return_photo_type;
  if (
    !row?.return_photo_data ||
    !type ||
    !(RETURN_PHOTO_TYPES as readonly string[]).includes(type)
  ) {
    return fileNotFound();
  }

  return new Response(new Uint8Array(row.return_photo_data), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `inline; filename="timemark-${params.id.slice(0, 8)}.${type === "image/png" ? "png" : "jpg"}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
