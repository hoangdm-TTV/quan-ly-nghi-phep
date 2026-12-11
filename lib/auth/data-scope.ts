import { SafeUser } from "@/lib/types/user";
import { hasRole } from "@/lib/auth/roles";

export interface UserDataScope {
  whereSql: string;
  params: string[];
}

/**
 * Tạo điều kiện phạm vi đọc dữ liệu theo quyền hiện hành.
 * Alias chỉ được truyền từ các truy vấn nội bộ, không lấy từ request của client.
 */
export function buildUserDataScope(user: SafeUser, alias = "u"): UserDataScope {
  if (hasRole(user, "ADMIN") || hasRole(user, "DIRECTOR")) {
    return { whereSql: "TRUE", params: [] };
  }

  const scopeConditions = [`${alias}.id = $1`];
  const params = [user.id];
  if (hasRole(user, "MANAGER") && user.department_id) {
    params.push(user.department_id);
    scopeConditions.push(`${alias}.department_id = $${params.length}`);
  }
  if (hasRole(user, "TEAM_LEAD") && user.team_id) {
    params.push(user.team_id);
    scopeConditions.push(`${alias}.team_id = $${params.length}`);
  }

  return {
    whereSql: `(${scopeConditions.join(" OR ")})`,
    params,
  };
}

/** Dùng cho các truy vấn mở rộng scope; ADMIN, ACCOUNTANT và DIRECTOR được xem toàn công ty. */
export function buildReportDataScope(
  user: SafeUser,
  alias = "u",
): UserDataScope {
  if (
    hasRole(user, "ADMIN") ||
    hasRole(user, "DIRECTOR") ||
    hasRole(user, "ACCOUNTANT")
  ) {
    return { whereSql: "TRUE", params: [] };
  }
  return buildUserDataScope(user, alias);
}

export function getUserDataScopeLabel(user: SafeUser): string {
  if (hasRole(user, "ADMIN") || hasRole(user, "DIRECTOR")) return "Toàn công ty";
  if (hasRole(user, "ACCOUNTANT"))
    return "Toàn công ty (đối soát và xác nhận đơn ra ngoài)";
  const labels = [];
  if (hasRole(user, "MANAGER") && user.department_id)
    labels.push(`Phòng ban: ${user.department_name || "Chưa đặt tên"}`);
  if (hasRole(user, "TEAM_LEAD") && user.team_id)
    labels.push(`Team: ${user.team_name || "Chưa đặt tên"}`);
  if (labels.length) return labels.join(" · ");
  return "Cá nhân";
}
