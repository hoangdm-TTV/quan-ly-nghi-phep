import { defineConfig, devices } from "@playwright/test";
import { E2E_CLIENT_IP } from "./tests/e2e/support/db";
import { resolveTestDatabaseUrl } from "./tests/integration/support/test-database";

/**
 * E2E chạy trên bản build production (`npm run build` trước) ở cổng riêng 3100,
 * trên database riêng TEST_DATABASE_URL (bị xoá sạch mỗi lần chạy), không dùng DATABASE_URL.
 *
 *   npm run build && npm run test:e2e
 *
 * Biến môi trường:
 *   E2E_PORT              cổng server thử (mặc định 3100)
 *   E2E_BROWSER_CHANNEL   "chrome" (mặc định, dùng Chrome đã cài) | "msedge" | "bundled"
 *   E2E_KEEP_DATA=1       không xoá dữ liệu mẫu sau khi chạy (để debug)
 */
const port = Number(process.env.E2E_PORT || 3100);
const baseURL = `http://localhost:${port}`;
const channel = process.env.E2E_BROWSER_CHANNEL ?? "chrome";

export default defineConfig({
  testDir: "./tests/e2e",
  // Các luồng dùng chung một database: chạy tuần tự cho ổn định.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./tests/e2e/support/global-setup.ts",
  globalTeardown: "./tests/e2e/support/global-teardown.ts",
  use: {
    baseURL,
    locale: "vi-VN",
    timezoneId: "Asia/Ho_Chi_Minh",
    // Bộ đếm đăng nhập sai theo IP của E2E tách khỏi người dùng thật (dọn được sau khi chạy).
    extraHTTPHeaders: { "x-real-ip": E2E_CLIENT_IP },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      testIgnore: /(responsive|phone-camera)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], ...(channel === "bundled" ? {} : { channel }) },
    },
    {
      name: "mobile-375",
      testMatch: /responsive\.spec\.ts/,
      use: {
        ...devices["Desktop Chrome"],
        ...(channel === "bundled" ? {} : { channel }),
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
    // roles-devices.spec.ts tự đổi cỡ máy cho cả 7 vai trò nên chỉ chạy trong "desktop".
    // Máy người dùng thật hay dùng (28/12/2026): iPhone màn hình lớn, rồi Android 360px.
    // WebKit là nhân của Safari; cần `npx playwright install webkit`.
    {
      name: "iphone",
      testMatch: /(responsive|mobile-forms|version-check|background-updates|auth|leave-flow|out-office-flow|phone-camera)\.spec\.ts/,
      use: { ...devices["iPhone 15 Pro Max"], viewport: { width: 440, height: 956 } },
    },
    {
      name: "android-360",
      testMatch: /(responsive|mobile-forms|auth|leave-flow|out-office-flow|phone-camera)\.spec\.ts/,
      use: {
        ...devices["Galaxy S9+"],
        ...(channel === "bundled" ? {} : { channel }),
        viewport: { width: 360, height: 800 },
      },
    },
  ],
  webServer: {
    command: `npx next start -p ${port}`,
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: resolveTestDatabaseUrl(),
      // Tắt Web Push: không gửi thông báo thật tới điện thoại người dùng có trong DB local.
      VAPID_PRIVATE_KEY: "",
      // Lấy IP từ X-Real-IP của E2E, không theo cấu hình proxy trong .env.
      TRUSTED_PROXY_HOPS: "0",
      // Không gọi dịch vụ tra địa chỉ thật; test tự trả lời thay.
      NOMINATIM_URL: "http://127.0.0.1:9",
    },
  },
});
