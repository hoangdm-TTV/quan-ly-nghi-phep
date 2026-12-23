"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db/pool";
import { requireAuth } from "@/lib/auth/permissions";
import { canManageHolidays } from "@/lib/auth/roles";

const holidaySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Tên ngày lễ phải có ít nhất 2 ký tự")
    .max(255, "Tên quá dài"),
  startDate: z
    .string()
    .refine(isRealDate, "Ngày bắt đầu không hợp lệ (dd/mm/yyyy)"),
  endDate: z
    .string()
    .refine(isRealDate, "Ngày kết thúc không hợp lệ (dd/mm/yyyy)"),
  isActive: z.string().optional(),
});

const DUPLICATE_ERROR = "Ngày lễ này đã tồn tại (trùng tên và ngày).";

function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: string })?.code === "23505";
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export type HolidayActionState = {
  success?: boolean;
  error?: string;
};

export async function createHolidayAction(
  _prevState: HolidayActionState | null,
  formData: FormData,
): Promise<HolidayActionState> {
  const currentUser = await requireAuth();
  if (!canManageHolidays(currentUser)) {
    return { error: "Bạn không có quyền quản lý ngày lễ." };
  }

  const validated = holidaySchema.safeParse({
    name: formData.get("name"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    isActive: formData.get("isActive"),
  });

  if (!validated.success) {
    return {
      error: validated.error.issues[0]?.message || "Dữ liệu không hợp lệ.",
    };
  }

  const { name, startDate, endDate, isActive } = validated.data;
  if (endDate < startDate) {
    return { error: "Ngày kết thúc không được nhỏ hơn ngày bắt đầu." };
  }

  try {
    await pool.query(
      `INSERT INTO holidays (name, start_date, end_date, is_active)
       VALUES ($1, $2, $3, $4)`,
      [name, startDate, endDate, isActive === "true"],
    );
  } catch (err) {
    if (isUniqueViolation(err)) return { error: DUPLICATE_ERROR };
    console.error("[Create Holiday Error]", err instanceof Error ? err.message : err);
    return { error: "Không thể tạo ngày lễ lúc này. Vui lòng thử lại sau." };
  }

  revalidatePath("/holidays");
  return { success: true };
}

export async function updateHolidayAction(
  _prevState: HolidayActionState | null,
  formData: FormData,
): Promise<HolidayActionState> {
  const currentUser = await requireAuth();
  if (!canManageHolidays(currentUser)) {
    return { error: "Bạn không có quyền quản lý ngày lễ." };
  }

  const parsedId = z.string().uuid().safeParse(formData.get("id"));
  if (!parsedId.success) return { error: "Thiếu mã ngày lễ." };
  const id = parsedId.data;

  const validated = holidaySchema.safeParse({
    name: formData.get("name"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    isActive: formData.get("isActive"),
  });

  if (!validated.success) {
    return {
      error: validated.error.issues[0]?.message || "Dữ liệu không hợp lệ.",
    };
  }

  const { name, startDate, endDate, isActive } = validated.data;
  if (endDate < startDate) {
    return { error: "Ngày kết thúc không được nhỏ hơn ngày bắt đầu." };
  }

  try {
    const result = await pool.query(
      `UPDATE holidays
       SET name = $1, start_date = $2, end_date = $3, is_active = $4, updated_at = NOW()
       WHERE id = $5`,
      [name, startDate, endDate, isActive === "true", id],
    );
    if (result.rowCount === 0) {
      return { error: "Không tìm thấy ngày lễ cần cập nhật." };
    }
  } catch (err) {
    if (isUniqueViolation(err)) return { error: DUPLICATE_ERROR };
    console.error("[Update Holiday Error]", err instanceof Error ? err.message : err);
    return {
      error: "Không thể cập nhật ngày lễ lúc này. Vui lòng thử lại sau.",
    };
  }

  revalidatePath("/holidays");
  return { success: true };
}

export async function deleteHolidayAction(
  _prevState: HolidayActionState | null,
  formData: FormData,
): Promise<HolidayActionState> {
  const currentUser = await requireAuth();
  if (!canManageHolidays(currentUser)) {
    return { error: "Bạn không có quyền quản lý ngày lễ." };
  }

  const parsedId = z.string().uuid().safeParse(formData.get("id"));
  if (!parsedId.success) return { error: "Thiếu mã ngày lễ." };
  const id = parsedId.data;

  try {
    const result = await pool.query("DELETE FROM holidays WHERE id = $1", [id]);
    if (result.rowCount === 0) {
      return { error: "Không tìm thấy ngày lễ cần xóa." };
    }
  } catch (err) {
    console.error("[Delete Holiday Error]", err instanceof Error ? err.message : err);
    return { error: "Không thể xóa ngày lễ lúc này. Vui lòng thử lại sau." };
  }

  revalidatePath("/holidays");
  return { success: true };
}
