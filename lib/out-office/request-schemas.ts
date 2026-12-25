import { z } from "zod";
import { isRealDate } from "@/lib/validation/date";

export const outOfficeRequestIdSchema = z.string().uuid("Mã đơn không hợp lệ.");

/** Dùng cho duyệt đơn và Kế toán xác nhận về. */
export const requestCommentSchema = z.object({
  requestId: outOfficeRequestIdSchema,
  comment: z
    .string()
    .trim()
    .max(1000, "Ghi chú không được vượt quá 1000 ký tự.")
    .optional(),
});

// Thứ tự trường quyết định lỗi nào được báo trước.
export const createOutOfficeSchema = z.object({
  requestDate: z.string().refine(isRealDate, "Ngày không hợp lệ (dd/mm/yyyy)"),
  requestKind: z.enum(["OUTING", "LATE_ARRIVAL", "EARLY_DEPARTURE"]),
  startTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Giờ bắt đầu không hợp lệ (HH:MM)"),
  endTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Giờ kết thúc không hợp lệ (HH:MM)"),
  reasonType: z.enum(["WORK", "PERSONAL"]).optional(),
  reason: z
    .string()
    .trim()
    .min(5, "Lý do xin ra ngoài phải có ít nhất 5 ký tự")
    .max(1000, "Lý do quá dài"),
});

export const editOutOfficeSchema = createOutOfficeSchema
  .omit({ requestKind: true })
  .extend({ requestId: outOfficeRequestIdSchema });

export type CreateOutOfficeInput = z.infer<typeof createOutOfficeSchema>;
export type EditOutOfficeInput = z.infer<typeof editOutOfficeSchema>;
