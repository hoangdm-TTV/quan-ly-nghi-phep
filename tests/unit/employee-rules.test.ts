import { describe, expect, it } from "vitest";
import { directorRoleError, employeeInputError, parseEmployeeForm } from "@/lib/admin/employee-rules";
import type { SafeUser } from "@/lib/types/user";

const ACTOR_ID = "00000000-0000-4000-8000-000000000001";
const OTHER_ID = "00000000-0000-4000-8000-000000000002";
const actor = { id: ACTOR_ID, role: "ADMIN", roles: ["ADMIN"] } as SafeUser;

function input(fields: Record<string, string> = {}, roles = ["STAFF"]) {
  const form = new FormData();
  const values = {
    fullName: "Nguyễn Văn A", email: "a@example.com", role: "STAFF", isActive: "true", password: "matkhau123",
    ...fields,
  };
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  for (const role of roles) form.append("roles", role);
  const parsed = parseEmployeeForm(form);
  if (!parsed.success) throw parsed.error;
  return parsed.data;
}

describe("employeeInputError", () => {
  it("hồ sơ mới hợp lệ; bỏ trống thì dùng mặc định", () => {
    const data = input();
    expect(employeeInputError(data, actor)).toBeNull();
    expect(data).toMatchObject({ overtimeCapMinutes: 60, employmentStatus: "ACTIVE", ledTeamIds: [] });
  });

  it.each<[string, Record<string, string>, string[], string]>([
    ["vai trò chính ngoài danh sách", {}, ["MANAGER"], "Vai trò chính"],
    ["tên đăng nhập có dấu cách", { loginUsername: "a b" }, ["STAFF"], "Tên tài khoản"],
    ["cấp ADMIN cho người khác", { role: "ADMIN" }, ["ADMIN"], "ADMIN"],
    ["tạo mới thiếu mật khẩu", { password: "" }, ["STAFF"], "Tài khoản mới"],
    ["mật khẩu quá 72 byte", { password: "ậ".repeat(25) }, ["STAFF"], "72 byte"],
    ["tự khóa mình", { id: ACTOR_ID, isActive: "false" }, ["STAFF"], "tự khóa"],
    ["tự đổi vai trò", { id: ACTOR_ID }, ["STAFF"], "tự thay đổi vai trò"],
  ])("từ chối: %s", (_name, fields, roles, message) => {
    expect(employeeInputError(input(fields, roles), actor)).toContain(message);
  });

  it("sửa người khác không cần nhập lại mật khẩu", () => {
    expect(employeeInputError(input({ id: OTHER_ID, password: "" }), actor)).toBeNull();
  });
});

describe("directorRoleError: không cấp, không gỡ vai trò Giám đốc", () => {
  const staff = { role: "STAFF" as const, roles: ["STAFF" as const] };
  const director = { role: "DIRECTOR" as const, roles: ["DIRECTOR" as const] };

  it("giữ nguyên thì được", () => {
    expect(directorRoleError(staff)).toBeNull();
    expect(directorRoleError(staff, staff)).toBeNull();
    expect(directorRoleError(director, director)).toBeNull();
  });

  it("cấp mới hoặc gỡ bỏ thì báo lỗi", () => {
    expect(directorRoleError(director)).toContain("Không thể cấp");
    expect(directorRoleError(director, staff)).toContain("Không thể cấp");
    expect(directorRoleError(staff, director)).toContain("vai trò chính của Giám đốc");
    expect(directorRoleError(staff, { role: "STAFF", roles: ["STAFF", "DIRECTOR"] })).toContain("Không thể đổi vai trò Giám đốc");
  });
});
