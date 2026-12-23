import type { SafeUser, UserRole } from "@/lib/types/user";

/** Tạo người dùng giả cho test luồng duyệt. Vai trò chính = phần tử đầu của `roles`. */
export function makeUser(
  id: string,
  roles: UserRole[],
  extra: Partial<SafeUser> = {},
): SafeUser {
  return {
    id,
    email: `${id}@example.test`,
    full_name: id,
    role: roles[0],
    roles,
    position: null,
    department_id: null,
    team_id: null,
    manager_id: null,
    is_active: true,
    employment_status: "ACTIVE",
    ...extra,
  };
}
