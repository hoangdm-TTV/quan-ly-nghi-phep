import { describe, expect, it } from "vitest";
import {
  addDays,
  formatDateTimeVN,
  formatIsoDateOrDash,
  formatIsoDateRangeVN,
  formatIsoDateVN,
  formatNumber,
  parseVNDateToIso,
} from "@/lib/date-time";
import {
  getMinimumLeaveStartDate,
  getVietnamDateOnly,
  isWithinLeaveNoticePeriod,
} from "@/lib/leave/notice-period";
import { normalizeNameSearch, rankByName } from "@/lib/search/name-search";
import {
  canApproveOutOfficeRequests,
  canApproveWorkflowRequests,
  canCancelCompletedRequests,
  canConfirmOutOfficeDepartures,
  canConfirmOutOfficeReturns,
  canManageHolidays,
  canManageLeaveNoticeExceptions,
  canViewAllRequests,
  canViewRequestScope,
  getLedTeamIds,
  hasRole,
} from "@/lib/auth/roles";
import { canManageHr } from "@/lib/auth/admin-account";
import { isRealDate, validDate } from "@/lib/validation/date";
import { detectFileType } from "@/lib/validation/file-signature";
import { isUuid } from "@/lib/validation/uuid";
import { loginIpAccountRateKey, loginRateKey } from "@/lib/auth/login-rate-limit";
import type { UserRole } from "@/lib/types/user";

describe("ngày giờ Việt Nam", () => {
  it("formatDateTimeVN đổi sang giờ Việt Nam (UTC+7)", () => {
    expect(formatDateTimeVN("2026-12-23T17:30:00Z")).toBe("00:30 24/12/2026");
    expect(formatDateTimeVN("không phải ngày")).toBe("");
  });

  it("formatIsoDateVN không lệch múi giờ và giữ giờ nếu có", () => {
    expect(formatIsoDateVN("2026-12-01")).toBe("01/12/2026");
    expect(formatIsoDateVN("2026-12-01 08:15")).toBe("08:15 01/12/2026");
    expect(formatIsoDateVN(null)).toBe("");
    expect(formatIsoDateVN("abc")).toBe("abc");
  });

  it("formatIsoDateRangeVN gộp khi cùng ngày", () => {
    expect(formatIsoDateRangeVN("2026-12-01", "2026-12-01")).toBe("01/12/2026");
    expect(formatIsoDateRangeVN("2026-12-01", "2026-12-03")).toBe("01/12/2026 → 03/12/2026");
  });

  it("addDays qua tháng, qua năm và năm nhuận", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("formatIsoDateOrDash và formatNumber", () => {
    expect(formatIsoDateOrDash("")).toBe("—");
    expect(formatIsoDateOrDash("2026-12-01")).toBe("01/12/2026");
    expect(formatNumber(1234.5)).toBe("1.234,5");
    expect(formatNumber(33.33)).toBe("33,3");
    expect(formatNumber(33.33, 0)).toBe("33");
  });

  it("parseVNDateToIso chỉ nhận ngày có thật", () => {
    expect(parseVNDateToIso("29/02/2028")).toBe("2028-02-29");
    expect(parseVNDateToIso("29/02/2027")).toBe("");
    expect(parseVNDateToIso("31/04/2026")).toBe("");
    expect(parseVNDateToIso("2026-12-01")).toBe("");
  });
});

describe("thời hạn báo trước 3 ngày khi xin nghỉ", () => {
  it("dùng ngày theo giờ Việt Nam, không theo UTC", () => {
    // 17:30 UTC ngày 23 = 00:30 ngày 24 ở Việt Nam.
    expect(getVietnamDateOnly(new Date("2026-12-23T17:30:00Z"))).toBe("2026-12-24");
    expect(getVietnamDateOnly(new Date("2026-12-23T16:59:00Z"))).toBe("2026-12-23");
  });

  it("ngày nghỉ sớm nhất = hôm nay + 3 ngày, đúng cả khi qua năm", () => {
    expect(getMinimumLeaveStartDate(new Date("2026-12-23T03:00:00Z"))).toBe("2026-12-26");
    expect(getMinimumLeaveStartDate(new Date("2026-12-30T20:00:00Z"))).toBe("2027-01-03");
  });

  it("ngày nghỉ trước mốc báo trước bị coi là chưa đủ thời hạn", () => {
    const now = new Date("2026-12-23T03:00:00Z");
    expect(isWithinLeaveNoticePeriod("2026-12-25", now)).toBe(true);
    expect(isWithinLeaveNoticePeriod("2026-12-26", now)).toBe(false);
  });
});

describe("tìm nhân viên theo tên", () => {
  const people = [
    { name: "Nguyễn Văn An", code: "NV001" },
    { name: "Trần Thị Nguyên", code: "NV002" },
    { name: "Đỗ Minh Đức", code: "NV003" },
    { name: "Nguyễn Thị Bình", code: "NV004" },
  ];
  const search = (query: string) =>
    rankByName(people, query, (p) => p.name, (p) => p.code).map((p) => p.name);

  it("normalizeNameSearch bỏ dấu, chữ thường, gộp khoảng trắng", () => {
    expect(normalizeNameSearch("  Đỗ   Minh ĐỨC ")).toBe("do minh duc");
  });

  it("gõ không dấu vẫn tìm ra", () => {
    expect(search("do duc")).toEqual(["Đỗ Minh Đức"]);
  });

  it("ưu tiên khớp đúng dấu và khớp vào tên (từ cuối)", () => {
    expect(search("nguyên")[0]).toBe("Trần Thị Nguyên");
  });

  it("mọi từ gõ vào phải khớp; tìm được theo mã nhân viên", () => {
    expect(search("nguyen binh")).toEqual(["Nguyễn Thị Bình"]);
    expect(search("NV003")).toEqual(["Đỗ Minh Đức"]);
    expect(search("không có ai")).toEqual([]);
  });

  it("ô tìm trống trả nguyên danh sách", () => {
    expect(search("   ")).toHaveLength(people.length);
  });
});

describe("phân quyền theo vai trò", () => {
  const user = (...roles: UserRole[]) => ({ role: roles[0], roles });

  it("hasRole xét cả vai trò phụ", () => {
    expect(hasRole(user("STAFF", "ACCOUNTANT"), "ACCOUNTANT")).toBe(true);
    expect(hasRole("MANAGER", "MANAGER")).toBe(true);
    expect(hasRole(user("STAFF"), "ADMIN")).toBe(false);
  });

  it("bảng quyền chính", () => {
    expect(canApproveWorkflowRequests(user("TEAM_LEAD"))).toBe(false);
    expect(canApproveWorkflowRequests(user("MANAGER"))).toBe(true);
    expect(canApproveOutOfficeRequests(user("TEAM_LEAD"))).toBe(true);
    expect(canApproveOutOfficeRequests(user("STAFF"))).toBe(false);
    expect(canConfirmOutOfficeDepartures(user("SECURITY"))).toBe(true);
    expect(canConfirmOutOfficeDepartures(user("ACCOUNTANT"))).toBe(false);
    expect(canConfirmOutOfficeReturns(user("ACCOUNTANT"))).toBe(true);
    expect(canCancelCompletedRequests(user("ADMIN"))).toBe(false);
    expect(canCancelCompletedRequests(user("ACCOUNTANT"))).toBe(true);
    expect(canViewAllRequests(user("MANAGER"))).toBe(false);
    expect(canViewRequestScope(user("MANAGER"))).toBe(true);
    expect(canViewRequestScope(user("STAFF"))).toBe(false);
    expect(canManageLeaveNoticeExceptions(user("DIRECTOR"))).toBe(true);
    expect(canManageLeaveNoticeExceptions(user("MANAGER"))).toBe(false);
    expect(canManageHolidays(user("DIRECTOR"))).toBe(false);
    expect(canManageHr(user("ADMIN"))).toBe(true);
    expect(canManageHr(user("DIRECTOR"))).toBe(false);
  });

  it("getLedTeamIds chỉ trả team khi có vai trò Trưởng nhóm", () => {
    expect(getLedTeamIds({ ...user("TEAM_LEAD"), led_team_ids: ["t1"] })).toEqual(["t1"]);
    expect(getLedTeamIds({ ...user("STAFF"), led_team_ids: ["t1"] })).toEqual([]);
    expect(getLedTeamIds(user("TEAM_LEAD"))).toEqual([]);
  });
});

describe("kiểm tra đầu vào / giới hạn đăng nhập", () => {
  it("isUuid", () => {
    expect(isUuid("3f2504e0-4f89-41d3-9a0c-0305e82c3301")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid(123)).toBe(false);
  });

  it("isRealDate / validDate chỉ nhận yyyy-mm-dd có thật", () => {
    expect(isRealDate("2028-02-29")).toBe(true);
    for (const value of ["", "2026-02-29", "2026-13-01", "2026-1-1", "01/12/2026"]) {
      expect(isRealDate(value)).toBe(false);
      expect(validDate(value)).toBeUndefined();
    }
    expect(validDate("2026-12-01")).toBe("2026-12-01");
    expect(validDate(null)).toBeUndefined();
    expect(validDate(undefined)).toBeUndefined();
  });

  it("detectFileType nhận diện theo byte đầu, tệp cụt hoặc lạ trả null", () => {
    const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(detectFileType(Buffer.from("%PDF-1.7"))).toBe("application/pdf");
    expect(detectFileType(Buffer.from([0xff, 0xd8, 0xff]))).toBe("image/jpeg");
    expect(detectFileType(png)).toBe("image/png");
    expect(detectFileType(Buffer.from("RIFF0000WEBP"))).toBe("image/webp");
    expect(detectFileType(Buffer.from("RIFF0000WAVE"))).toBeNull();
    expect(detectFileType(png.subarray(0, 7))).toBeNull();
    expect(detectFileType(Buffer.from([0xff, 0xd8]))).toBeNull();
    expect(detectFileType(Buffer.alloc(0))).toBeNull();
  });

  it("khóa giới hạn đăng nhập không phân biệt hoa thường/khoảng trắng và không lộ tên đăng nhập", () => {
    expect(loginRateKey(" HoangDM ")).toBe(loginRateKey("hoangdm"));
    expect(loginRateKey("hoangdm")).not.toContain("hoangdm");
    expect(loginIpAccountRateKey("1.2.3.4", "a")).not.toBe(loginIpAccountRateKey("1.2.3.5", "a"));
  });
});
