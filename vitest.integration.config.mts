import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";
import { resolveTestDatabaseUrl } from "./tests/integration/support/test-database";

// Test tích hợp: gọi thật server action / route handler trên DB RIÊNG (TEST_DATABASE_URL).
// Không bao giờ dùng DATABASE_URL trong .env — xem tests/integration/support/test-database.ts.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/integration/support/global-setup.ts"],
    setupFiles: ["tests/integration/support/mocks.ts"],
    // Các file dùng chung một database: chạy lần lượt.
    fileParallelism: false,
    hookTimeout: 60_000,
    testTimeout: 20_000,
    env: {
      TZ: "UTC",
      DATABASE_URL: resolveTestDatabaseUrl(),
      // Không gửi Web Push, không gọi Gemini.
      VAPID_PRIVATE_KEY: "",
      AI_API_KEY: "",
    },
  },
});
