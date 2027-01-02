import { describe, expect, it } from "vitest";
import { buildMenu, findActiveGroup, findActiveHref, isGroup, opensAllGroups } from "@/components/dashboard/menu-items";
import type { UserRole } from "@/lib/types/user";

const COUNTS = { leave: 1, outOffice: 2, outOfficeDepartures: 3, outOfficeReturns: 4 };
const menu = (role: UserRole, hourly = false) => buildMenu({ role, roles: [role] }, COUNTS, hourly);
/** Menu dạng chữ: "Phần: Mục, Nhóm[con, con]". */
const outline = (role: UserRole) =>
  menu(role).map(
    ({ title, items }) =>
      `${title}: ${items.map((item) => (isGroup(item) ? `${item.name}[${item.children.map((child) => child.name).join(", ")}]` : item.name)).join(", ")}`,
  );
const active = (role: UserRole, url: string) => {
  const { pathname, searchParams } = new URL(url, "http://x");
  return [findActiveHref(menu(role), pathname, searchParams), findActiveGroup(menu(role), pathname)];
};

describe("danh mục theo vai trò", () => {
  it("nhân viên, bảo vệ: bấm thẳng, không có nhóm", () => {
    expect(outline("STAFF")).toEqual([": Tổng quan", "Đơn từ: Nghỉ phép, Ra ngoài", "Công ty: Danh bạ nhân sự"]);
    expect(outline("SECURITY")).toEqual([
      ": Tổng quan", "Cần xử lý: Xác nhận bắt đầu ra", "Đơn từ: Nghỉ phép, Ra ngoài", "Công ty: Danh bạ nhân sự",
    ]);
  });

  it.each<[UserRole, string, string, string]>([
    ["TEAM_LEAD", "Duyệt đơn ra ngoài", "Đơn trong team", ""],
    ["MANAGER", "Duyệt đơn nghỉ phép, Duyệt đơn ra ngoài", "Đơn phòng ban", ""],
    ["DIRECTOR", "Duyệt đơn nghỉ phép, Duyệt đơn ra ngoài", "Toàn bộ đơn công ty", ", Ngoại lệ báo trước"],
    ["ACCOUNTANT", "Xác nhận đã về", "Toàn bộ đơn công ty", ""],
  ])("%s", (role, queues, scope, extra) => {
    expect(outline(role)).toEqual([
      ": Tổng quan",
      `Cần xử lý: ${queues}`,
      `Đơn từ: Nghỉ phép[Đơn của tôi, ${scope}${extra}], Ra ngoài[Đơn của tôi, ${scope}]`,
      "Công ty: Báo cáo, Danh bạ nhân sự",
    ]);
  });

  it("Admin: đủ mọi mục, phần quản trị nằm trong nhóm", () => {
    expect(outline("ADMIN")).toEqual([
      ": Tổng quan",
      "Cần xử lý: Duyệt đơn nghỉ phép, Duyệt đơn ra ngoài, Xác nhận bắt đầu ra, Xác nhận đã về",
      "Đơn từ: Nghỉ phép[Đơn của tôi, Toàn bộ đơn công ty, Ngoại lệ báo trước], Ra ngoài[Đơn của tôi, Toàn bộ đơn công ty]",
      "Công ty: Báo cáo, Danh bạ nhân sự, " +
        "Bảng công[Công của tôi, Bảng công công ty, Dữ liệu chấm công, Chấm theo giờ, Bảng lương, Dữ liệu Google Sheet, Quản lý bảng công], " +
        "Quản trị[Quản trị nhân sự, Quản lý ngày lễ, Nhắc đơn chờ, Đánh giá hành vi, Số liệu sử dụng, Giám sát trợ lý AI]",
    ]);
    expect(menu("ADMIN")[1].items.map((item) => "badge" in item && item.badge)).toEqual([1, 2, 3, 4]);
  });

  it("chấm công theo giờ chỉ hiện với người phải chấm", () => {
    expect(menu("STAFF", true)[0].items.map((item) => item.name)).toEqual(["Tổng quan", "Chấm công theo giờ"]);
  });

  it("chỉ menu Admin đủ dài để thu gọn nhóm", () => {
    for (const role of ["STAFF", "SECURITY", "TEAM_LEAD", "MANAGER", "DIRECTOR", "ACCOUNTANT"] as const) {
      expect(opensAllGroups(menu(role)), role).toBe(true);
    }
    expect(opensAllGroups(menu("ADMIN"))).toBe(false);
  });
});

describe("mục đang đứng", () => {
  it.each<[UserRole, string, string, string]>([
    ["STAFF", "/", "/", ""],
    ["STAFF", "/leave/new", "/leave", ""],
    ["STAFF", "/out-office/abc", "/out-office", ""],
    ["MANAGER", "/leave", "/leave?tab=scope", "leave"],
    ["MANAGER", "/leave?tab=mine&page=2", "/leave?tab=mine", "leave"],
    ["MANAGER", "/out-office/new", "/out-office?tab=mine", "out-office"],
    ["MANAGER", "/leave/abc", "", "leave"],
    ["DIRECTOR", "/approvals/leave", "/approvals/leave", ""],
    ["DIRECTOR", "/approvals/leave/exceptions", "/approvals/leave/exceptions", "leave"],
    ["ADMIN", "/approvals/out-office/returns", "/approvals/out-office/returns", ""],
    ["ADMIN", "/admin/behavior/settings", "/admin/behavior", "admin"],
    ["ADMIN", "/holidays", "/holidays", "admin"],
    ["ADMIN", "/timesheet/attendance/12", "/timesheet/attendance", "timesheet"],
  ])("%s ở %s", (role, url, href, group) => {
    expect(active(role, url)).toEqual([href, group]);
  });
});
