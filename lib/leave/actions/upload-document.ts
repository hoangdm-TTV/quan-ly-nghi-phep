"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { canSubmitPersonalRequests } from "@/lib/auth/roles";
import { withTransaction } from "@/lib/db/transaction";
import { detectFileType } from "@/lib/validation/file-signature";
import type { LeaveActionState } from "../action-state";
import { leaveRequestIdSchema } from "../request-schemas";
import { recordLeaveChange } from "../request-store";
import { LEAVE_STATUS, type LeaveStatus } from "../workflow";

const MAX_LEAVE_DOCUMENT_SIZE = 5 * 1024 * 1024;

type LeaveDocument = { bytes: Buffer; mimeType: string; fileName: string };

/** Kiểm tra loại, dung lượng và nội dung thật của tệp người dùng gửi lên. */
async function readLeaveDocument(
  value: FormDataEntryValue | null,
): Promise<LeaveDocument | { error: string }> {
  if (!value || typeof value === "string") {
    return { error: "Vui lòng chọn ảnh hoặc PDF giấy nghỉ phép đã ký." };
  }
  if (!["application/pdf", "image/png", "image/jpeg"].includes(value.type)) {
    return { error: "Chỉ chấp nhận tệp PDF, PNG hoặc JPEG." };
  }
  if (value.size <= 0 || value.size > MAX_LEAVE_DOCUMENT_SIZE) {
    return {
      error:
        value.type === "application/pdf"
          ? "Tệp PDF phải có dung lượng lớn hơn 0 và không vượt quá 5 MB."
          : "Ảnh phải có dung lượng lớn hơn 0 và không vượt quá 5 MB sau khi nén.",
    };
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(await value.arrayBuffer());
  } catch {
    return { error: "Không thể đọc tệp đã chọn. Vui lòng thử lại." };
  }
  if (detectFileType(bytes) !== value.type) {
    return {
      error: "Nội dung tệp không khớp với định dạng PDF, PNG hoặc JPEG.",
    };
  }

  const fileName =
    value.name
      .normalize("NFKC")
      .replace(/[\/\\\u0000-\u001f\u007f]/g, "_")
      .trim()
      .slice(0, 180) || "signed-leave-document";
  return { bytes, mimeType: value.type, fileName };
}

/** Khoá đơn và kiểm tra người dùng được nộp giấy; trả lỗi hoặc null. */
async function checkUploadAllowed(
  client: PoolClient,
  requestId: string,
  userId: string,
): Promise<{ error: string } | null> {
  const result = await client.query<{
    employee_id: string;
    status: LeaveStatus;
    has_document: boolean;
  }>(
    `SELECT employee_id, status, document_data IS NOT NULL AS has_document
       FROM leave_requests
      WHERE id = $1
      FOR UPDATE`,
    [requestId],
  );
  const leaveRequest = result.rows[0];
  if (!leaveRequest) return { error: "Không tìm thấy đơn nghỉ phép." };
  if (leaveRequest.employee_id !== userId) {
    return { error: "Chỉ người tạo đơn mới được nộp giấy nghỉ phép." };
  }
  if (
    leaveRequest.status !== LEAVE_STATUS.WAITING_FOR_DOC ||
    leaveRequest.has_document
  ) {
    return {
      error:
        "Chỉ có thể nộp giấy một lần khi đơn đang ở trạng thái chờ nộp giấy.",
    };
  }
  return null;
}

/** Lưu tệp và hoàn tất đơn; trả về thời điểm nộp, hoặc null nếu đơn đã bị đổi ở nơi khác. */
async function saveDocument(
  client: PoolClient,
  requestId: string,
  userId: string,
  document: LeaveDocument,
): Promise<Date | null> {
  const result = await client.query<{ document_uploaded_at: Date }>(
    `UPDATE leave_requests
        SET document_data = $1,
            document_mime_type = $2,
            document_file_name = $3,
            document_uploaded_at = NOW(),
            document_url = $4,
            status = $7,
            updated_at = NOW()
      WHERE id = $5
        AND employee_id = $6
        AND status = $8
        AND document_data IS NULL
      RETURNING document_uploaded_at`,
    [
      document.bytes,
      document.mimeType,
      document.fileName,
      `/api/leave/${requestId}/document`,
      requestId,
      userId,
      LEAVE_STATUS.COMPLETED,
      LEAVE_STATUS.WAITING_FOR_DOC,
    ],
  );
  return result.rows[0]?.document_uploaded_at ?? null;
}

/** Chủ đơn nộp giấy đã ký sau khi được duyệt; tệp và trạng thái được lưu cùng một transaction. */
export async function uploadLeaveDocumentAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const currentUser = await requireAuth();
  if (!canSubmitPersonalRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền nộp giấy nghỉ phép." };
  }
  const parsedId = leaveRequestIdSchema.safeParse(formData.get("requestId"));
  if (!parsedId.success) return { error: "Mã đơn nghỉ phép không hợp lệ." };
  const requestId = parsedId.data;
  const document = await readLeaveDocument(formData.get("documentFile"));
  if ("error" in document) return document;

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        const denied = await checkUploadAllowed(client, requestId, currentUser.id);
        if (denied) return denied;

        const uploadedAt = await saveDocument(client, requestId, currentUser.id, document);
        if (!uploadedAt) {
          return {
            error:
              "Đơn đã được cập nhật ở nơi khác. Tải lại trang và kiểm tra trạng thái.",
          };
        }
        await recordLeaveChange(client, {
          requestId,
          actorId: currentUser.id,
          action: "LEAVE_DOCUMENT_UPLOADED",
          before: { status: LEAVE_STATUS.WAITING_FOR_DOC },
          after: {
            status: LEAVE_STATUS.COMPLETED,
            document_file_name: document.fileName,
            document_uploaded_at: uploadedAt,
          },
        });
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Upload Leave Document Error]", error);
    return {
      error: "Không thể lưu giấy nghỉ phép lúc này. Vui lòng thử lại sau.",
    };
  }

  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath("/");
  redirect(`/leave/${requestId}`);
}
