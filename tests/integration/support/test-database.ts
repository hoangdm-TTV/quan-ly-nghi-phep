/**
 * Chọn DB cho test tích hợp. Global setup XOÁ SẠCH schema của DB này nên có 4 lớp chặn:
 *   1. Phải khai báo TEST_DATABASE_URL, không tự lấy DATABASE_URL.
 *   2. Chỉ nhận PostgreSQL trên máy (localhost).
 *   3. Tên DB phải kết thúc bằng "_test" hoặc "-test", và khác DB trong DATABASE_URL.
 *   4. Chỉ xoá DB đang rỗng hoặc đã mang dấu TEST_DATABASE_MARKER (xem global-setup.ts).
 */
import fs from "node:fs";
import path from "node:path";

export const TEST_DATABASE_MARKER = "quan-ly-nghi-phep: DB test tích hợp, bị xoá sạch mỗi lần chạy";
export const PROJECT_ROOT = path.resolve(__dirname, "../../..");

/** Biến môi trường > .env.local > .env. Chỉ đọc đúng một khoá, không nạp cả file. */
function readSetting(key: string): string | undefined {
  if (process.env[key]) return process.env[key];
  for (const name of [".env.local", ".env"]) {
    const file = path.join(PROJECT_ROOT, name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=(.*)$/.exec(line);
      if (match?.[1] === key) return match[2].trim().replace(/^['"](.*)['"]$/, "$1");
    }
  }
  return undefined;
}

export function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}

/** Ném lỗi nếu `testUrl` không chắc chắn là DB test. Thông báo lỗi không chứa mật khẩu. */
export function assertSafeTestUrl(testUrl: string | undefined, appUrl: string | undefined): string {
  if (!testUrl) {
    throw new Error(
      "Chưa đặt TEST_DATABASE_URL. Ví dụ: postgresql://postgres:<mật khẩu>@localhost:5432/quan_ly_nghi_phep_test " +
        "(DB riêng, sẽ bị xoá sạch mỗi lần chạy; chưa có thì tự tạo).",
    );
  }
  const url = new URL(testUrl);
  const name = databaseName(testUrl);
  // pg cho phép ?host=... / ?dbname=... ghi đè phần trước dấu "?", nên không nhận tham số nào.
  if (url.search) throw new Error("TEST_DATABASE_URL không được kèm tham số sau dấu ?.");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error(`Test tích hợp chỉ chạy trên localhost, không chạy trên "${url.hostname}".`);
  }
  if (!/^[A-Za-z0-9_-]+[_-]test$/.test(name)) {
    throw new Error(`Tên DB test phải kết thúc bằng "_test" hoặc "-test" (đang là "${name}").`);
  }
  if (appUrl && databaseName(appUrl) === name) {
    throw new Error("TEST_DATABASE_URL đang trỏ cùng tên DB với DATABASE_URL.");
  }
  return testUrl;
}

export function resolveTestDatabaseUrl(): string {
  return assertSafeTestUrl(readSetting("TEST_DATABASE_URL"), readSetting("DATABASE_URL"));
}
