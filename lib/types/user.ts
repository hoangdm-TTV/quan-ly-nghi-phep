export type UserRole =
  "STAFF" | "TEAM_LEAD" | "MANAGER" | "ACCOUNTANT" | "ADMIN" | "DIRECTOR" | "SECURITY";
export type EmploymentStatus = "ACTIVE" | "SUSPENDED" | "TERMINATED";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  roles: UserRole[];
  position: string | null;
  department_id: string | null;
  team_id: string | null;
  manager_id: string | null;
  is_active: boolean;
  employment_status: EmploymentStatus;
  created_at: Date;
  updated_at: Date;
}

// User dành cho session và phía client/UI (loại bỏ trường nhạy cảm như password_hash)
export interface SafeUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  roles: UserRole[];
  position: string | null;
  department_id: string | null;
  department_name?: string | null;
  team_id: string | null;
  team_name?: string | null;
  /** Các team người dùng phụ trách với vai trò TEAM_LEAD (bảng team_leads). */
  led_team_ids?: string[];
  led_team_names?: string[];
  manager_id: string | null;
  is_active: boolean;
  employment_status: EmploymentStatus;
}

export interface UserWithPassword extends User {
  login_username?: string | null;
  password_hash: string;
}

export interface SessionData {
  id: string;
  user_id: string;
  expires_at: Date;
  created_at: Date;
}
