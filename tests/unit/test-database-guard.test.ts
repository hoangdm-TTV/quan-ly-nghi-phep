import { describe, expect, it } from "vitest";
import { assertSafeTestUrl } from "../integration/support/test-database";

const APP = "postgresql://u:p@127.0.0.1:5432/quan-ly-nghi-phep";
const check = (url?: string, app = APP) => () => assertSafeTestUrl(url, app);

describe("chốt chặn DB của test tích hợp", () => {
  it.each<[string, string | undefined, string]>([
    ["thiếu biến", undefined, "TEST_DATABASE_URL"],
    ["DB của app", APP, "_test"],
    ["máy khác", "postgresql://u:p@db.example.com/x_test", "localhost"],
    ["tham số ghi đè host", "postgresql://u:p@localhost/x_test?host=db.example.com", "tham số"],
  ])("từ chối: %s", (_name, url, message) => {
    expect(check(url)).toThrow(message);
  });

  it("từ chối khi trùng tên DB trong DATABASE_URL, kể cả khác cách viết host", () => {
    expect(check("postgresql://u:p@localhost/x_test", "postgresql://u:p@127.0.0.1/x_test")).toThrow("DATABASE_URL");
  });

  it("nhận DB test riêng trên localhost", () => {
    const url = "postgresql://u:p@localhost:5432/quan_ly_nghi_phep_test";
    expect(check(url)()).toBe(url);
  });
});
