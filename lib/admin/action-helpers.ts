/** Phần dùng chung của các action quản trị nhân sự (không phải "use server": không gọi được từ trình duyệt). */
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { canManageHr } from "@/lib/auth/admin-account";

export async function requireHrAdmin() {
  const user = await requireAuth();
  if (!canManageHr(user)) throw new Error("Không có quyền quản trị nhân sự.");
  return user;
}

export const nameSchema = z.object({ name: z.string().trim().min(2).max(255) });
