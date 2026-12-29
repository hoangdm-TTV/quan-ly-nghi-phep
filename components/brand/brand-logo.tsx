import Image from "next/image";
import Link from "next/link";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  showBadge?: boolean;
  href?: string;
  className?: string;
  logoOnly?: boolean;
  /** Canh giữa nhãn + phụ đề trên mobile (dùng cho trang đăng nhập) */
  centerOnMobile?: boolean;
}

export default function BrandLogo({
  size = "md",
  subtitle = "Quản lý nghỉ phép & đơn ra ngoài",
  showBadge = true,
  href = "/",
  className = "",
  logoOnly = false,
  centerOnMobile = false,
}: BrandLogoProps) {
  const isSm = size === "sm";
  const isLg = size === "lg";

  const content = (
    <div className={`flex min-w-0 items-center gap-2.5 sm:gap-3 ${className}`}>
      <div
        className={`relative bg-white rounded-xl sm:rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-center shrink-0 overflow-hidden ${
          isSm
            ? "w-10 h-10 p-1 rounded-lg"
            : isLg
              ? "w-14 h-14 sm:w-16 sm:h-16 p-2 rounded-2xl"
              : "w-11 h-11 sm:w-12 sm:h-12 p-1.5"
        }`}
      >
        <Image
          src="/logo.png"
          alt="Tri Thức Việt"
          width={isLg ? 64 : isSm ? 40 : 48}
          height={isLg ? 64 : isSm ? 40 : 48}
          className="w-full h-full object-contain"
          priority
        />
      </div>

      {!logoOnly && <div className={`flex min-w-0 flex-col ${centerOnMobile ? "items-center sm:items-start" : ""}`}>
        {showBadge && (
          <span className="mb-1 inline-flex w-fit items-center px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-[#e0f2fe] text-[#0284c7] border border-[#bae6fd] tracking-wide leading-none">
            NỘI BỘ
          </span>
        )}
        {subtitle && (
          <p
            className={`text-slate-500 font-normal leading-snug line-clamp-2 mt-0.5 sm:mt-1 ${
              isSm ? "text-[10px]" : isLg ? "text-sm" : "text-xs sm:text-[13px]"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="group inline-flex min-h-11 min-w-11 items-center hover:opacity-90 transition-opacity">
        {content}
      </Link>
    );
  }

  return content;
}
