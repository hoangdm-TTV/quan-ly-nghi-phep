import { z } from "zod";
import { isRealDate } from "@/lib/validation/date";

export const leaveRequestIdSchema = z.string().uuid("Mã đơn không hợp lệ.");

const periodFields = {
  startDate: z
    .string()
    .refine(isRealDate, "Ngày bắt đầu không hợp lệ (dd/mm/yyyy)"),
  endDate: z
    .string()
    .refine(isRealDate, "Ngày kết thúc không hợp lệ (dd/mm/yyyy)"),
  startDayPart: z.enum(["MORNING", "AFTERNOON"]).default("MORNING"),
  endDayPart: z.enum(["MORNING", "AFTERNOON"]).default("AFTERNOON"),
};

const contentFields = {
  contactPhone: z
    .string()
    .trim()
    .min(9, "Số điện thoại liên hệ phải có ít nhất 9 chữ số.")
    .max(20, "Số điện thoại liên hệ quá dài.")
    .refine((value) => {
      const digits = value.replace(/\D/g, "");
      return (
        /^\+?[0-9][0-9\s().-]*$/.test(value) &&
        digits.length >= 9 &&
        digits.length <= 15
      );
    }, "Số điện thoại liên hệ không hợp lệ."),
  reason: z
    .string()
    .trim()
    .min(5, "Lý do nghỉ phép phải có ít nhất 5 ký tự")
    .max(1000, "Lý do quá dài"),
};

// Thứ tự trường quyết định lỗi nào được báo trước.
export const createLeaveSchema = z.object({
  ...periodFields,
  replacementUserId: z.string().uuid().optional().or(z.literal("")),
  handoverNote: z
    .string()
    .trim()
    .max(2000, "Ghi chú bàn giao không được vượt quá 2000 ký tự.")
    .optional(),
  ...contentFields,
});

export const editLeaveSchema = z.object({
  requestId: leaveRequestIdSchema,
  ...periodFields,
  ...contentFields,
});

export type CreateLeaveInput = z.infer<typeof createLeaveSchema>;
export type EditLeaveInput = z.infer<typeof editLeaveSchema>;
