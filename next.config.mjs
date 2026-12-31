import { fileURLToPath } from "node:url";
import {
  DEV_TUNNEL_HOST,
  getAllowedOriginHosts,
} from "./lib/http/allowed-origins.mjs";

const isDev = process.env.NODE_ENV === "development";

/**
 * CSP: chỉ tải tài nguyên từ chính app. 'unsafe-inline' cho script/style vì
 * Next chèn script khởi tạo inline; 'unsafe-eval' + ws: chỉ cần khi chạy dev (HMR).
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "frame-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // Chống clickjacking: chỉ chính app được nhúng trang của mình (iframe xem trước đơn).
  "frame-ancestors 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(self), payment=()",
  },
  ...(isDev
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]),
];

// Mã riêng cho mỗi lần build, để app đang mở biết đã có bản mới (components/shared/version-check.tsx).
// Ghi vào process.env để các tiến trình con của `next build` dùng chung một mã.
if (!isDev) process.env.NEXT_PUBLIC_APP_VERSION ||= Date.now().toString(36);

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_APP_VERSION: process.env.NEXT_PUBLIC_APP_VERSION ?? "" },
  // Không lộ "X-Powered-By: Next.js".
  poweredByHeader: false,

  // Dev server nhận request qua đúng tunnel của dự án (không wildcard).
  ...(isDev ? { allowedDevOrigins: [DEV_TUNNEL_HOST] } : {}),

  // Tách riêng thư mục build dev và prod để tránh xung đột cache
  distDir: isDev ? ".next-dev" : ".next",

  // Chỉ ảnh hưởng `npm run dev`: mặc định Next bỏ trang không dùng quá 60 giây, bấm lại phải
  // biên dịch lại. Không giữ lâu hơn: mỗi lần sửa file, Next biên dịch lại mọi trang đang giữ.
  onDemandEntries: { maxInactiveAge: 10 * 60 * 1000 },

  // Next không tự hạ cú pháp của thư viện: để nguyên thì `?.` trong đó làm hỏng mọi trang trên Chrome < 80 và
  // iOS < 13.4. Trình duyệt dùng thêm thư viện nào còn cú pháp mới thì tests/unit/old-browsers.test.ts sẽ báo.
  transpilePackages: ["tailwind-merge"],

  // Tắt Image Optimization API (/_next/image): dự án chỉ dùng next/image cho logo,
  // và API này có lỗ hổng RCE/DoS đã công bố ở nhiều phiên bản Next.
  images: { unoptimized: true },

  experimental: {
    // Trang tải trước khi rê chuột/chạm vào menu (menu-link.tsx) chỉ dùng lại tối đa 30 giây
    // (mặc định 5 phút) để không hiện dữ liệu cũ.
    staleTimes: { dynamic: 0, static: 30 },
    serverActions: {
      // Tệp lớn nhất là ảnh đại diện / giấy cũ 5MB; chừa thêm cho multipart/form-data.
      bodySizeLimit: "6mb",
      allowedOrigins: getAllowedOriginHosts(),
    },
  },

  // Vá lỗi React làm lọc/gửi form bị treo khi trang có <Suspense> (chi tiết trong loader).
  webpack(config, { isServer }) {
    if (!isServer) {
      config.module.rules.push({
        test: /next[\\/]dist[\\/]compiled[\\/]react-dom[\\/]cjs[\\/]react-dom-client\.(production|development)\.js$/,
        enforce: "pre",
        loader: fileURLToPath(
          new URL("./scripts/patch-react-suspense-loader.cjs", import.meta.url),
        ),
      });
    }
    return config;
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
