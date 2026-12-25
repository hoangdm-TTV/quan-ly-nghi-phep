import { UserRole } from "@/lib/types/user";

export const ROLE_LABELS: Record<UserRole, string> = {
  STAFF: "Nhân viên",
  TEAM_LEAD: "Trưởng nhóm",
  MANAGER: "Trưởng phòng",
  ACCOUNTANT: "Kế toán",
  ADMIN: "Quản trị hệ thống",
  DIRECTOR: "Giám đốc",
  SECURITY: "Bảo vệ",
};

export function getRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role] || role;
}
