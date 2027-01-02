"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { validMonth } from "@/lib/timesheet/month";
import { isUuid } from "@/lib/validation/uuid";
import { positionKey } from "./positions";
import { PAYROLL_FIELDS, RATE_FIELDS } from "./settings";
import { deletePayrollVersion, savePayrollVersion, type PayrollKind, type PayrollOwner } from "./store";
import { fromLabel, rangeLabel } from "./versions";

export type PayrollActionState = { success?: string; error?: string };

const NOT_FOUND: Record<PayrollKind, string> = {
  shared: "Không tìm thấy phòng ban. Vui lòng tải lại trang.",
  rates: "Không tìm thấy phòng ban. Vui lòng tải lại trang.",
  position: "Không tìm thấy chức vụ. Vui lòng tải lại trang.",
  personal: "Không tìm thấy nhân viên. Vui lòng tải lại trang.",
};
const NO_PERMISSION = "Chỉ Admin được làm việc này.";
const FAILED = "Không thể lưu lúc này. Vui lòng thử lại sau.";
const MONEY_HINT = "nhập số tiền, ví dụ 8.000.000";

/** Nhận cả "8000000" và "8.000.000"; ô bỏ trống là lỗi, không hiểu thành 0. */
const money = z
  .string()
  .transform((value) => value.replace(/[.,\s]/g, ""))
  .pipe(z.string().regex(/^\d{1,9}$/).transform(Number));
const salary = money.refine((value) => value > 0);
/** Nhận cả "1,5" và "1.5", tối đa 2 chữ số lẻ. */
const decimal = z
  .string()
  .transform((value) => value.trim().replace(",", "."))
  .pipe(z.string().regex(/^\d{1,3}(\.\d{1,2})?$/).transform(Number));
const factor = decimal.refine((value) => value <= 10);
const percent = decimal.refine((value) => value <= 100);
/** Ô bỏ trống: theo mức rộng hơn. */
const orShared = <T extends z.ZodType>(schema: T) =>
  z.union([z.string().regex(/^\s*$/).transform(() => null), schema]);

const settingsSchema = z.object({
  baseSalary: salary,
  responsibilityAllowance: money,
  travelPerDay: money,
  mealPerDay: money,
  overtimeMealPerDay: money,
  insuranceSalary: money,
});
/** Mức của chức vụ hoặc của một người. */
const partialSchema = z.object({
  baseSalary: orShared(salary),
  responsibilityAllowance: orShared(money),
  travelPerDay: orShared(money),
  mealPerDay: orShared(money),
  overtimeMealPerDay: orShared(money),
  insuranceSalary: orShared(money),
});
const ratesSchema = z.object({
  night: factor,
  overtime: factor,
  nightOvertime: factor,
  sunday: factor,
  sundayNight: factor,
  holiday: factor,
  holidayNight: factor,
  insurancePercent: percent,
  unionPercent: percent,
  diligenceBonus: money,
});

const HINTS = { factor: "nhập hệ số từ 0 đến 10, ví dụ 1,5", percent: "nhập từ 0 đến 100, ví dụ 10,5", money: MONEY_HINT };

const MONEY_FIELDS = PAYROLL_FIELDS.map((field) => ({ ...field, hint: MONEY_HINT }));
const FORMS: Record<PayrollKind, {
  schema: z.ZodType<Record<string, number | null>>;
  fields: Array<{ name: string; label: string; hint: string }>;
  saved: string;
}> = {
  shared: { schema: settingsSchema, fields: MONEY_FIELDS, saved: "mức lương" },
  position: { schema: partialSchema, fields: MONEY_FIELDS, saved: "mức của chức vụ" },
  personal: { schema: partialSchema, fields: MONEY_FIELDS, saved: "mức riêng" },
  rates: { schema: ratesSchema, fields: RATE_FIELDS.map((field) => ({ ...field, hint: HINTS[field.kind] })), saved: "hệ số" },
};

const positionSchema = z.string().max(150).transform(positionKey).pipe(z.string().min(1));

/** Đọc chủ của mức (phòng ban, chức vụ, tài khoản); báo lỗi khi thiếu hoặc sai. */
function readOwner(formData: FormData): PayrollOwner | { error: string } {
  const parsed = z.enum(["shared", "rates", "position", "personal"]).safeParse(formData.get("kind"));
  if (!parsed.success) return { error: FAILED };
  const kind = parsed.data;
  const id = formData.get("id");
  if (!isUuid(id)) return { error: NOT_FOUND[kind] };
  if (kind !== "position") return { kind, id };
  const position = positionSchema.safeParse(formData.get("position"));
  return position.success ? { kind, id, position: position.data } : { error: NOT_FOUND[kind] };
}

export async function savePayrollAction(_previous: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const owner = readOwner(formData);
  if ("error" in owner) return owner;
  const from = validMonth(formData.get("from"));
  if (!from) return { error: "Hãy chọn tháng bắt đầu áp dụng." };
  const { schema, fields, saved } = FORMS[owner.kind];
  const parsed = schema.safeParse(Object.fromEntries(fields.map(({ name }) => [name, formData.get(name)])));
  if (!parsed.success) {
    const wrong = fields.find(({ name }) => parsed.error.issues.some((issue) => issue.path[0] === name));
    return { error: `Kiểm tra lại ô "${wrong?.label}": ${wrong?.hint}.` };
  }
  try {
    const result = await savePayrollVersion(owner, from, parsed.data, user.id);
    if (result === "NOT_FOUND") return { error: NOT_FOUND[owner.kind] };
    revalidatePath("/timesheet/payroll");
    return { success: `Đã lưu ${saved}: ${rangeLabel(from, result.next).toLowerCase()}.` };
  } catch (error) {
    console.error("[Payroll Settings Error]", error instanceof Error ? error.message : error);
    return { error: FAILED };
  }
}

export async function deletePayrollAction(_previous: PayrollActionState, formData: FormData): Promise<PayrollActionState> {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) return { error: NO_PERMISSION };
  const owner = readOwner(formData);
  if ("error" in owner) return owner;
  const from = validMonth(formData.get("from"));
  if (!from) return { error: "Không tìm thấy bản cần xóa. Vui lòng tải lại trang." };
  try {
    if (!(await deletePayrollVersion(owner, from, user.id))) {
      return { error: "Bản này không còn. Vui lòng tải lại trang." };
    }
  } catch (error) {
    console.error("[Payroll Settings Error]", error instanceof Error ? error.message : error);
    return { error: "Không thể xóa lúc này. Vui lòng thử lại sau." };
  }
  revalidatePath("/timesheet/payroll");
  return { success: `Đã xóa bản ${fromLabel(from).toLowerCase()}.` };
}
