import { pool } from "@/lib/db/pool";
import { getCurrentUser, canAccessUserData } from "@/lib/auth/permissions";
import { getSafeUserById } from "@/lib/db/queries/users";
import { attachmentResponse, fileNotFound, fileUnauthorized } from "@/lib/http/file-response";
import { DOCUMENT_DOWNLOAD_STATUSES, DOCUMENT_MIME_TYPES } from "@/lib/requests/documents";
import { isUuid } from "@/lib/validation/uuid";

export const runtime = "nodejs";

export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const currentUser = await getCurrentUser();
  if (!currentUser) return fileUnauthorized();
  if (!isUuid(params.id)) return fileNotFound();

  const metadataResult = await pool.query<{
    employee_id: string;
    status: string;
    return_document_mime_type: string | null;
    return_document_file_name: string | null;
  }>(
    `SELECT employee_id, status, return_document_mime_type, return_document_file_name
       FROM out_office_requests
      WHERE id = $1 AND return_document_data IS NOT NULL
      LIMIT 1`,
    [params.id],
  );
  const metadata = metadataResult.rows[0];
  if (
    !metadata ||
    !DOCUMENT_DOWNLOAD_STATUSES.includes(metadata.status) ||
    !metadata.return_document_mime_type
  ) {
    return fileNotFound();
  }

  const applicant = await getSafeUserById(metadata.employee_id);
  if (!applicant || !canAccessUserData(currentUser, applicant)) {
    return fileNotFound();
  }

  const fileResult = await pool.query<{ return_document_data: Buffer }>(
    `SELECT return_document_data
       FROM out_office_requests
      WHERE id = $1 AND status = ANY($2::text[])
      LIMIT 1`,
    [params.id, DOCUMENT_DOWNLOAD_STATUSES],
  );
  const fileBuffer = fileResult.rows[0]?.return_document_data;
  if (!fileBuffer || !DOCUMENT_MIME_TYPES.has(metadata.return_document_mime_type)) {
    return fileNotFound();
  }

  return attachmentResponse(
    fileBuffer,
    metadata.return_document_mime_type,
    metadata.return_document_file_name || "return-document",
  );
}
