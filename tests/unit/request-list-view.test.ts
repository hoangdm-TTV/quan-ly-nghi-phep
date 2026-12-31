import { describe, expect, it } from "vitest";
import { getRequestListView, type RequestListSearchParams } from "@/lib/requests/list-view";
import type { SafeUser, UserRole } from "@/lib/types/user";

const person = (...roles: UserRole[]) => ({ id: "u1", role: roles[0], roles }) as SafeUser;
const view = (user: SafeUser, params: RequestListSearchParams = {}, status = "ALL") =>
  getRequestListView(user, params, "/leave", status);

describe("getRequestListView", () => {
  it("nhân viên chỉ có danh sách của mình, kể cả khi sửa URL", () => {
    const list = view(person("STAFF"), { tab: "scope" });
    expect(list).toMatchObject({ canSubmit: true, hasScope: false, activeTab: "mine" });
    expect(list.tabHref("mine")).toBe("/leave");
  });

  it("người xem theo phạm vi: mặc định mở phạm vi, tab=mine mở đơn cá nhân", () => {
    expect(view(person("MANAGER")).activeTab).toBe("scope");
    expect(view(person("MANAGER"), { tab: "mine" }).activeTab).toBe("mine");
  });

  it("nút trạng thái giữ bộ lọc và số dòng, chỉ kèm tham số ngày của kiểu xem đang chọn", () => {
    const list = view(
      person("MANAGER"),
      { teamId: "t1", view: "month", month: "2026-12", year: "2025", pageSize: "50", page: "3" },
      "PENDING",
    );
    expect(list.statusHref("COMPLETED")).toBe(
      "/leave?tab=scope&status=COMPLETED&teamId=t1&view=month&month=2026-12&pageSize=50",
    );
    expect(list.statusHref("ALL")).not.toContain("status=");
    expect(list.pageParams).toMatchObject({ status: "PENDING", year: undefined });
    expect(list.activeFilterCount).toBe(2);
  });

  it("URL cũ chỉ có from/to thì hiểu là khoảng ngày", () => {
    const list = view(person("MANAGER"), { from: "2026-12-01", to: "2026-12-05" });
    expect(list.scopeFilter).toMatchObject({ fromDate: "2026-12-01", toDate: "2026-12-05" });
  });

  it("xuất file: đơn cá nhân không kèm bộ lọc nhân viên", () => {
    const params = { employeeId: "e1", departmentId: "d1" };
    expect(view(person("MANAGER"), params, "PENDING").exportParams).toEqual({
      type: "leave",
      status: "PENDING",
      ...params,
    });
    expect(view(person("MANAGER"), { ...params, tab: "mine" }).exportParams).toEqual({ type: "leave" });
  });
});
