const isDev = process.env.NODE_ENV === "development";

/**
 * Origin ngoài được phép gọi Server Actions (khi truy cập qua proxy/tunnel đổi Host).
 * Chỉ liệt kê ĐÚNG host — KHÔNG dùng wildcard kiểu "*.devtunnels.ms" vì ai cũng
 * tạo được subdomain ở đó và dùng nó để giả mạo request (CSRF).
 * Thêm host khác qua biến môi trường SERVER_ACTION_ALLOWED_ORIGINS (phân cách dấu phẩy).
 */
const PROJECT_TUNNEL_HOST = "l4dgp5bs-3000.asse.devtunnels.ms";
const extraAllowedOrigins = (process.env.SERVER_ACTION_ALLOWED_ORIGINS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const allowedOrigins = [
  PROJECT_TUNNEL_HOST,
  ...(isDev ? ["localhost:3000"] : []),
  ...extraAllowedOrigins,
];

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
    value: "camera=(self), microphone=(), geolocation=(), payment=()",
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

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Không lộ "X-Powered-By: Next.js".
  poweredByHeader: false,

  // Dev server nhận request qua đúng tunnel của dự án (không wildcard).
  ...(isDev ? { allowedDevOrigins: [PROJECT_TUNNEL_HOST] } : {}),

  // Tách riêng thư mục build dev và prod để tránh xung đột cache
  distDir: isDev ? ".next-dev" : ".next",

  // Tắt Image Optimization API (/_next/image): dự án chỉ dùng next/image cho logo,
  // và API này có lỗ hổng RCE/DoS đã công bố ở nhiều phiên bản Next.
  images: { unoptimized: true },

  experimental: {
    serverActions: {
      // Tệp lớn nhất là ảnh đại diện / giấy cũ 5MB; chừa thêm cho multipart/form-data.
      bodySizeLimit: "6mb",
      allowedOrigins,
    },
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
