"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { canSubmitPersonalRequests } from "@/lib/auth/roles";
import { withTransaction } from "@/lib/db/transaction";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import {
  recordRequestSignature,
  resolveSignerSignature,
} from "@/lib/signatures/server";
import type { OutOfficeActionState } from "../action-state";
import { calculateEstimatedHours } from "../calculator";
import {
  exceedsHourLimit,
  HOUR_LIMIT_ERROR,
  isFixedTimeFrameValid,
  NO_WORKING_HOURS_ERROR,
  resolveReasonType,
} from "../request-rules";
import { createOutOfficeSchema, type CreateOutOfficeInput } from "../request-schemas";
import {
  hasOverlappingOutOffice,
  lockEmployeeOutOffice,
  recordOutOfficeChange,
} from "../request-store";
import type { OutOfficeReasonType } from "../workflow";

type NewOutOffice = Omit<CreateOutOfficeInput, "reasonType"> & {
  reasonType: OutOfficeReasonType;
  estimatedHours: number;
};

/** Kiểm tra dữ liệu gửi lên (không đọc DB) và tính số giờ ở máy chủ. */
function parseNewRequest(formData: FormData): { error: string } | NewOutOffice {
  const parsed = createOutOfficeSchema.safeParse({
    requestDate: formData.get("requestDate"),
    requestKind: formData.get("requestKind"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    reasonType: formData.get("reasonType") ?? undefined,
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." };
  }
  const input = parsed.data;
  const { requestKind, startTime, endTime } = input;
  const reasonType = resolveReasonType(requestKind, input.reasonType);
  if (!reasonType) return { error: "Vui lòng chọn mục đích ra ngoài." };
  if (!isFixedTimeFrameValid(requestKind, startTime, endTime)) {
    return { error: "Khung giờ cố định không hợp lệ; vui lòng tải lại biểu mẫu." };
  }

  let estimatedHours: number;
  try {
    estimatedHours = calculateEstimatedHours(startTime, endTime);
  } catch {
    return { error: "Khoảng thời gian không hợp lệ." };
  }
  if (estimatedHours === 0) return { error: NO_WORKING_HOURS_ERROR };
  if (exceedsHourLimit(requestKind, reasonType, estimatedHours)) {
    return { error: HOUR_LIMIT_ERROR };
  }
  return { ...input, reasonType, estimatedHours };
}

/** Ghi đơn mới kèm lịch sử; trả về mã đơn. */
async function insertRequest(
  client: PoolClient,
  employeeId: string,
  input: NewOutOffice,
): Promise<string> {
  const values = {
    request_date: input.requestDate,
    start_time: input.startTime,
    end_time: input.endTime,
    estimated_hours: input.estimatedHours,
    request_kind: input.requestKind,
    reason_type: input.reasonType,
    reason: input.reason,
    // Đi muộn chỉ ghi nhận, không cần duyệt.
    status: input.requestKind === "LATE_ARRIVAL" ? "RECORDED" : "PENDING",
  };
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO out_office_requests
       (employee_id, request_date, start_time, end_time, estimated_hours, request_kind, reason_type, reason, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      employeeId,
      values.request_date,
      values.start_time,
      values.end_time,
      values.estimated_hours,
      values.request_kind,
      values.reason_type,
      values.reason,
      values.status,
    ],
  );
  const requestId = inserted.rows[0].id;
  await recordOutOfficeChange(client, {
    requestId,
    actorId: employeeId,
    action: "CREATED",
    after: values,
  });
  return requestId;
}

/** DB chưa chạy migration 007 nên không nhận loại lý do của đơn đi muộn/về sớm. */
function isMissingReasonTypeMigration(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23514" &&
    "constraint" in error &&
    error.constraint === "out_office_requests_reason_type_check"
  );
}

/** Tạo đơn ra ngoài / đi muộn / về sớm. */
export async function createOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  if (!canSubmitPersonalRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền tạo đơn ra ngoài." };
  }
  if (
    formData.get("requestKind") !== "LATE_ARRIVAL" &&
    (!currentUser.manager_id || currentUser.manager_id === currentUser.id)
  ) {
    return { error: "Bạn chưa được gán người duyệt hợp lệ. Vui lòng liên hệ quản trị nhân sự." };
  }

  const input = parseNewRequest(formData);
  if ("error" in input) return input;

  const { signature, error: signatureError } = await resolveSignerSignature(
    currentUser.id,
    formData.get("signatureData"),
  );
  if (!signature) return { error: signatureError };

  let requestId: string;
  try {
    const result = await withTransaction(
      async (client): Promise<{ error: string } | { requestId: string }> => {
        await lockEmployeeOutOffice(client, currentUser.id);
        if (await hasOverlappingOutOffice(client, currentUser.id, input)) {
          return {
            error: "Bạn đã có một đơn ra ngoài khác trong cùng khoảng thời gian này.",
          };
        }
        const newRequestId = await insertRequest(client, currentUser.id, input);
        await recordRequestSignature(client, {
          requestType: "OUT_OFFICE",
          requestId: newRequestId,
          signerRole: "APPLICANT",
          signerId: currentUser.id,
          signerName: currentUser.full_name,
          signature,
        });
        return { requestId: newRequestId };
      },
    );
    if ("error" in result) return result;
    requestId = result.requestId;
  } catch (error) {
    console.error("[Create Gate Pass Error]", error);
    return {
      error: isMissingReasonTypeMigration(error)
        ? "Cơ sở dữ liệu chưa được cập nhật loại lý do cho đơn đi muộn/về sớm. Vui lòng báo quản trị viên áp dụng migrations/007_out_office_security_departure_and_request_kinds.sql."
        : "Không thể tạo đơn xin ra ngoài lúc này. Vui lòng thử lại sau.",
    };
  }

  await settleNotifications(requestId, {
    ...(input.requestKind === "LATE_ARRIVAL"
      ? { lateArrival: notify("MANAGER_LATE_ARRIVAL", "OUT_OFFICE", requestId) }
      : {
          approvers: notify("APPROVERS_REVIEW_NEEDED", "OUT_OFFICE", requestId),
          directors: notify("DIRECTORS_NEW_REQUEST", "OUT_OFFICE", requestId),
        }),
    teamLeads: notify("TEAM_LEADS_CREATED", "OUT_OFFICE", requestId),
  });
  revalidatePath("/out-office");
  redirect("/out-office");
}
