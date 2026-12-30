import { describe, expect, it } from "vitest";
import { accuracyLabel, betterFix, formatAddress, isPrecise, type Fix } from "@/lib/hourly-checks/place";

const fix = (accuracy: number, at = 0): Fix => ({ latitude: 21, longitude: 105, accuracy, at });

describe("vị trí chấm công", () => {
  it("từ 50 m trở xuống mới là chính xác", () => {
    expect([15, 50, 50.4, 50_000].map(isPrecise)).toEqual([true, true, false, false]);
    expect([14.2, 50.4, 1234, 50_000].map(accuracyLabel)).toEqual(["15 m", "51 m", "1,2 km", "50 km"]);
  });

  it("giữ lần đo tốt nhất, trừ khi đã cũ và có lần mới vẫn chính xác", () => {
    const good = fix(10);
    expect(betterFix(null, fix(900)).accuracy).toBe(900);
    expect(betterFix(fix(900), good)).toBe(good);
    expect(betterFix(good, fix(30, 5_000))).toBe(good);
    expect(betterFix(good, fix(30, 40_000)).accuracy).toBe(30);
    expect(betterFix(good, fix(900, 40_000))).toBe(good);
  });

  it("viết địa chỉ từ đường tới tỉnh, bỏ số nhà, thiếu cấp nào bỏ cấp đó", () => {
    expect(formatAddress({ house_number: "79", road: "Phố Đinh Tiên Hoàng", suburb: "Phường Hoàn Kiếm", city: "Hà Nội", country: "Việt Nam" }))
      .toBe("Phố Đinh Tiên Hoàng, Phường Hoàn Kiếm, Hà Nội");
    // Dữ liệu thật ở Nam Sơn: `city` là tên vùng, tỉnh chỉ có ở mã ISO.
    expect(formatAddress({ road: "Ngõ 422 Đường Đàm Văn Tiết", quarter: "Tự Thôn", suburb: "Phường Nam Sơn", city: "Kinh Bắc", "ISO3166-2-lvl4": "VN-56" }))
      .toBe("Ngõ 422 Đường Đàm Văn Tiết, Tự Thôn, Phường Nam Sơn, Bắc Ninh");
    expect(formatAddress({ quarter: "Khu A", city: "Tỉnh B", "ISO3166-2-lvl4": "VN-00" })).toBe("Khu A, Tỉnh B");
    expect(formatAddress({ village: "Xã A", state: "Tỉnh Bắc Ninh" })).toBe("Xã A, Tỉnh Bắc Ninh");
    expect(formatAddress({ country: "Việt Nam" })).toBeNull();
    expect(formatAddress(undefined)).toBeNull();
  });
});
