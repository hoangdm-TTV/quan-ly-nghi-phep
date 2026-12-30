import Link from "next/link";

/** Hai nút đổi kiểu xem cùng một tháng dữ liệu chấm công. */
export default function ViewLinks({ links }: { links: Array<{ label: string; href: string; isCurrent: boolean }> }) {
  return (
    <nav aria-label="Kiểu xem" className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:inline-grid">
      {links.map(({ label, href, isCurrent }) => (
        <Link
          key={label}
          href={href}
          prefetch={false}
          aria-current={isCurrent ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-center text-sm font-semibold mouse:min-h-10 ${
            isCurrent ? "bg-white text-brand shadow-xs" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
