"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { withTransaction } from "@/lib/db/transaction";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import { refreshApplicantSignature } from "@/lib/signatures/server";
import type { OutOfficeActionState } from "../action-state";
import { calculateEstimatedHours } from "../calculator";
import {
  EARLY_DEPARTURE_LOCKED_ERROR,
  lockChangeableEarlyDeparture,
} from "../early-departure-store";
import { exceedsHourLimit, NO_WORKING_HOURS_ERROR } from "../request-rules";
import { outOfficeRequestIdSchema } from "../request-schemas";
import { lockEmployeeOutOffice, recordOutOfficeChange } from "../request-store";
import { revalidateChangedOutOffice } from "../revalidate";

const convertEarlyDepartureSchema = z.object({
  requestId: outOfficeRequestIdSchema,
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Giờ quay lại không hợp lệ (HH:MM)"),
  reasonType: z.enum(["WORK", "PERSONAL"], {
    error: "Vui lòng chọn mục đích ra ngoài.",
  }),
});
type ConvertInput = z.infer<typeof convertEarlyDepartureSchema>;

/** Số giờ ra ngoài sau khi đổi, hoặc lỗi của giờ quay lại. */
function getOutingHours(
  current: { start_time: string; end_time: string },
  { endTime, reasonType }: ConvertInput,
): { error: string } | { hours: number } {
  // Giờ quay lại phải trước giờ kết thúc ca, nếu không thì vẫn là về sớm.
  if (endTime <= current.start_time || endTime >= current.end_time) {
    return {
      error: `Giờ quay lại phải sau ${current.start_time} và trước ${current.end_time}.`,
    };
  }
  let hours: number;
  try {
    hours = calculateEstimatedHours(current.start_time, endTime);
  } catch {
    return { error: "Khoảng giờ không hợp lệ." };
  }
  if (hours === 0) return { error: NO_WORKING_HOURS_ERROR };
  if (exceedsHourLimit("OUTING", reasonType, hours)) {
    return { error: "Đơn ra ngoài việc riêng không được vượt quá 4 giờ làm việc." };
  }
  return { hours };
}

/** Đưa đơn về chờ duyệt với nội dung ra ngoài, bỏ dấu duyệt cũ và ký lại. */
async function saveAsOuting(
  client: PoolClient,
  userId: string,
  { requestId, endTime, reasonType }: ConvertInput,
  hours: number,
): Promise<void> {
  await client.query(
    `UPDATE out_office_requests
        SET request_kind = 'OUTING', end_time = $1, estimated_hours = $2,
            reason_type = $3, status = 'PENDING', approver_id = NULL, updated_at = NOW()
      WHERE id = $4`,
    [endTime, hours, reasonType, requestId],
  );
  // Lần duyệt cũ là cho đơn về sớm: bỏ dấu duyệt trên giấy, người nộp ký lại theo nội dung mới.
  await client.query(
    `DELETE FROM request_signatures
      WHERE request_type = 'OUT_OFFICE' AND request_id = $1 AND signer_role <> 'APPLICANT'`,
    [requestId],
  );
  await refreshApplicantSignature(client, "OUT_OFFICE", requestId, userId);
}

/**
 * Người nộp đổi đơn về sớm đã duyệt thành đơn ra ngoài: giữ ngày, giờ ra, lý do;
 * nhập giờ quay lại + mục đích. Đơn quay về Chờ duyệt (bỏ dấu duyệt cũ) và đi lại
 * luồng ra ngoài từ đầu: duyệt → Bảo vệ xác nhận ra → ảnh Timemark / Kế toán xác nhận về.
 */
export async function convertEarlyDepartureToOutingAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = convertEarlyDepartureSchema.safeParse({
    requestId: formData.get("requestId"),
    endTime: formData.get("endTime"),
    reasonType: formData.get("reasonType") ?? undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Thông tin đổi đơn không hợp lệ." };
  }
  const input = parsed.data;
  const { requestId } = input;

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        await lockEmployeeOutOffice(client, user.id);
        const current = await lockChangeableEarlyDeparture(client, requestId, user.id);
        if (!current) return { error: EARLY_DEPARTURE_LOCKED_ERROR };
        const outing = getOutingHours(current, input);
        if ("error" in outing) return outing;

        await saveAsOuting(client, user.id, input, outing.hours);
        await recordOutOfficeChange(client, {
          requestId,
          actorId: user.id,
          action: "UPDATED",
          before: {
            request_kind: current.request_kind,
            status: current.status,
            end_time: current.end_time,
            estimated_hours: current.estimated_hours,
          },
          after: {
            request_kind: "OUTING",
            status: "PENDING",
            end_time: input.endTime,
            estimated_hours: outing.hours,
            reason_type: input.reasonType,
          },
        });
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Convert Early Departure Error]", error);
    return { error: "Không thể đổi đơn lúc này. Vui lòng thử lại sau." };
  }

  revalidateChangedOutOffice(requestId);
  revalidatePath(`/out-office/${requestId}/form`);
  await settleNotifications(requestId, {
    approvers: notify("APPROVERS_REVIEW_NEEDED", "OUT_OFFICE", requestId),
    earlyDepartureConverted: notify("OTHERS_EARLY_DEPARTURE_CONVERTED", "OUT_OFFICE", requestId),
  });
  return { success: true };
}
