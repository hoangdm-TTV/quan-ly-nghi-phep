import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// Windows: chạy `npm test` từ đường dẫn ổ đĩa viết HOA (PowerShell/cmd: D:\quan-ly-nghi-phep).
// Chạy từ Git Bash ("d:\...") làm Vitest nạp 2 bản module, mọi test lỗi "reading 'config'".
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Logic ngày/giờ phải cho cùng kết quả dù máy chạy test ở múi giờ nào.
    env: { TZ: "UTC" },
    restoreMocks: true,
  },
});
