import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import VersionCheck from "@/components/shared/version-check";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "900"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Tri Thức Việt | Quản lý nghỉ phép và đơn ra ngoài",
    template: "%s | Tri Thức Việt",
  },
  description:
    "Hệ thống nội bộ quản lý nghỉ phép và đơn xin ra ngoài cho cán bộ công nhân viên công ty Tri Thức Việt: quy trình phê duyệt nhiều cấp, phân quyền theo vai trò, dashboard đối soát chấm công.",
  keywords: [
    "tri thức việt",
    "quản lý nghỉ phép",
    "đơn xin ra ngoài",
    "phê duyệt nghỉ phép",
    "quản lý nhân sự",
    "chấm công",
    "gate pass",
    "leave management",
  ],
  authors: [{ name: "Tri Thức Việt IT & HR" }],
  robots: {
    index: false,
    follow: false,
  },
  openGraph: {
    title: "Tri Thức Việt | Quản lý nghỉ phép và đơn ra ngoài",
    description:
      "Hệ thống nội bộ quản lý nghỉ phép và đơn xin ra ngoài công ty Tri Thức Việt.",
    locale: "vi_VN",
    type: "website",
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Tri Thức Việt",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/logo.png", type: "image/png" },
    ],
    apple: "/logo.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Thanh điều hướng dưới tự chừa vạch Home (--safe-bottom trong globals.css).
  viewportFit: "cover",
  themeColor: "#005a3c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="antialiased min-h-screen text-slate-900 bg-[#f6f7f5]">
        {children}
        <VersionCheck />
      </body>
    </html>
  );
}
