import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/next-path";
import { getCurrentUser } from "@/lib/auth/permissions";
import LoginForm from "@/components/login-form";
import BrandLogo from "@/components/brand/brand-logo";
import { CalendarDays, CheckCircle2, Clock, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "Đăng nhập | TRI THỨC VIỆT - Quản lý Nghỉ phép & Đơn ra ngoài",
};

export default async function LoginPage(props: {
  searchParams?: Promise<{ next?: string | string[] }>;
}) {
  const next = safeNextPath((await props.searchParams)?.next);
  const user = await getCurrentUser();
  if (user) {
    redirect(next);
  }

  return (
    <div className="min-h-screen bg-[#f6f7f5] lg:grid lg:grid-cols-12">
      {/* Left panel: Brand & Highlights (Desktop) */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-[#00452e] via-brand to-[#0a4d44] p-10 text-white lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:col-span-5 xl:p-14">
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-100 backdrop-blur-xs">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Cổng thông tin nội bộ</span>
          </div>
          <h1 className="mt-6 text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
            Tri Thức Việt
          </h1>
          <p className="mt-2 text-base text-emerald-100/90">
            Hệ thống quản lý nghỉ phép, đơn ra ngoài &amp; phê duyệt trực tuyến.
          </p>
        </div>

        <div className="relative z-10 space-y-4">
          <div className="flex items-start gap-3.5 rounded-2xl bg-white/10 p-4 backdrop-blur-xs">
            <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-emerald-200" />
            <div>
              <p className="text-sm font-semibold">Đăng ký nghỉ phép nhanh</p>
              <p className="mt-0.5 text-xs text-emerald-100/80">
                Tạo đơn, theo dõi tiến trình và lưu trữ biểu mẫu tự động.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 rounded-2xl bg-white/10 p-4 backdrop-blur-xs">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-200" />
            <div>
              <p className="text-sm font-semibold">
                Ra ngoài, đi muộn &amp; về sớm
              </p>
              <p className="mt-0.5 text-xs text-emerald-100/80">
                Xác nhận ra/về minh bạch, đối soát chấm công chính xác.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 rounded-2xl bg-white/10 p-4 backdrop-blur-xs">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-200" />
            <div>
              <p className="text-sm font-semibold">Phê duyệt mọi lúc mọi nơi</p>
              <p className="mt-0.5 text-xs text-emerald-100/80">
                Thông báo tức thì trên cả điện thoại và máy tính.
              </p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-emerald-100/70">
          © {new Date().getFullYear()} Công ty Tri Thức Việt
        </p>

        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-white/5" />
      </div>

      {/* Right panel: Login form */}
      <div className="flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6 lg:col-span-7 lg:py-12 xl:col-span-7">
        <div className="flex w-full max-w-md flex-col items-center text-center">
          <div className="mb-6 flex justify-center">
            <BrandLogo
              size="lg"
              subtitle="Quản lý Nghỉ phép & Đơn ra ngoài"
              showBadge={true}
              href="/login"
              centerOnMobile
              className="flex-col sm:flex-row text-center sm:text-left items-center justify-center"
            />
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-slate-500 lg:hidden">
            Cổng thông tin nội bộ dành cho cán bộ công nhân viên công ty Tri Thức
            Việt
          </p>
        </div>

        <div className="mt-6 w-full max-w-md">
          <div className="rounded-3xl border border-slate-200/70 bg-white px-5 py-8 shadow-[0_2px_10px_rgba(15,23,42,0.04)] sm:px-10 sm:py-10">
            <LoginForm next={next} />
          </div>
        </div>
      </div>
    </div>
  );
}
