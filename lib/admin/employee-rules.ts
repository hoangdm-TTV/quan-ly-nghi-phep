/** Đọc và kiểm tra form hồ sơ nhân viên; không đụng DB. */
import { z } from "zod";
import { PRIMARY_ADMIN_EMAIL } from "@/lib/auth/admin-account";
import type { SafeUser } from "@/lib/types/user";
import { isUuid } from "@/lib/validation/uuid";

function isUuidOrEmpty(value: string) {
  return value === "" || isUuid(value);
}

const userRoleSchema = z.enum([
  "STAFF",
  "TEAM_LEAD",
  "MANAGER",
  "ACCOUNTANT",
  "ADMIN",
  "DIRECTOR",
  "SECURITY",
]);
const userRolesSchema = z
  .array(userRoleSchema)
  .min(1, "Chọn ít nhất một vai trò.")
  .refine((roles) => new Set(roles).size === roles.length);

const employeeSchema = z.object({
  id: z.string().uuid().optional(),
  employeeCode: z.string().trim().max(50).optional(),
  loginUsername: z.string().trim().max(100).optional(),
  fullName: z.string().trim().min(2).max(255),
  email: z.string().trim().email().max(255),
  role: userRoleSchema,
  roles: userRolesSchema,
  position: z.string().trim().max(150).optional(),
  overtimeCapMinutes: z.coerce
    .number()
    .int("Mức tăng ca không hợp lệ.")
    .min(0, "Mức tăng ca không hợp lệ.")
    .max(600, "Mức tăng ca tối đa 10 giờ."),
  departmentId: z.string().refine(isUuidOrEmpty),
  teamId: z.string().refine(isUuidOrEmpty),
  managerId: z.string().refine(isUuidOrEmpty),
  ledTeamIds: z.array(z.string().uuid("Team phụ trách không hợp lệ.")).max(100),
  employmentStatus: z.enum(["ACTIVE", "SUSPENDED", "TERMINATED"]),
  isActive: z.enum(["true", "false"]),
  password: z.string().optional(),
});

export type EmployeeInput = z.infer<typeof employeeSchema>;

export function parseEmployeeForm(formData: FormData) {
  return employeeSchema.safeParse({
    id: formData.get("id") || undefined,
    employeeCode: formData.get("employeeCode") || undefined,
    loginUsername: formData.get("loginUsername") || undefined,
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    role: formData.get("role"),
    roles: formData.getAll("roles"),
    position: formData.get("position") || undefined,
    overtimeCapMinutes: formData.get("overtimeCapMinutes") || 60,
    departmentId: formData.get("departmentId") || "",
    teamId: formData.get("teamId") || "",
    managerId: formData.get("managerId") || "",
    ledTeamIds: formData.getAll("ledTeamIds"),
    employmentStatus: formData.get("employmentStatus") || "ACTIVE",
    isActive: formData.get("isActive"),
    password: formData.get("password") || "",
  });
}

/** Lỗi của dữ liệu nhập khi `actor` lưu hồ sơ; null khi hợp lệ. */
export function employeeInputError(data: EmployeeInput, actor: SafeUser): string | null {
  const employeeId = data.id || undefined;
  if (!data.roles.includes(data.role)) {
    return "Vai trò chính phải nằm trong danh sách vai trò được cấp.";
  }
  if (
    data.loginUsername &&
    !/^[A-Za-z0-9._-]+$/.test(data.loginUsername)
  ) {
    return "Tên tài khoản chỉ được dùng chữ cái, số, dấu chấm, gạch ngang hoặc gạch dưới.";
  }
  if (
    data.roles.includes("ADMIN") &&
    data.email.trim() !== PRIMARY_ADMIN_EMAIL
  )
    return "Chỉ tài khoản quản trị hệ thống được chỉ định mới có vai trò ADMIN.";
  if (
    !employeeId &&
    (!data.password ||
      data.password.length < 8 ||
      Buffer.byteLength(data.password, "utf8") > 72)
  ) {
    return "Tài khoản mới cần mật khẩu từ 8 ký tự, tối đa 72 byte.";
  }
  if (
    employeeId &&
    data.password &&
    (data.password.length < 8 || Buffer.byteLength(data.password, "utf8") > 72)
  ) {
    return "Mật khẩu mới cần từ 8 ký tự và tối đa 72 byte.";
  }
  if (
    employeeId &&
    employeeId === actor.id &&
    (data.isActive !== "true" || data.employmentStatus !== "ACTIVE")
  ) {
    return "Không thể tự khóa tài khoản đang đăng nhập.";
  }
  if (
    employeeId === actor.id &&
    (data.role !== actor.role ||
      data.roles.length !== actor.roles.length ||
      data.roles.some((role) => !actor.roles.includes(role)))
  ) {
    return "Không thể tự thay đổi vai trò tài khoản đang đăng nhập.";
  }
  if (employeeId === actor.id && data.email.trim() !== PRIMARY_ADMIN_EMAIL)
    return "Không thể đổi email tài khoản quản trị hệ thống.";
  if (employeeId && employeeId === actor.id && data.password) {
    return "Hãy đổi mật khẩu của chính bạn trong trang Hồ sơ tài khoản.";
  }
  return null;
}

/** Trang quản trị nhân sự không được cấp hay gỡ vai trò Giám đốc. `current` vắng mặt khi thêm mới. */
export function directorRoleError(
  data: Pick<EmployeeInput, "role" | "roles">,
  current?: { role: string; roles: string[] },
): string | null {
  if (current?.role === "DIRECTOR" && data.role !== "DIRECTOR")
    return "Không thể đổi vai trò chính của Giám đốc từ trang quản trị nhân sự.";
  const wasDirector = Boolean(current?.roles?.includes("DIRECTOR"));
  const willBeDirector = data.roles.includes("DIRECTOR");
  if (wasDirector && !willBeDirector)
    return "Không thể đổi vai trò Giám đốc từ trang quản trị nhân sự.";
  if (willBeDirector && !wasDirector)
    return "Không thể cấp vai trò Giám đốc từ trang quản trị nhân sự.";
  return null;
}
