import Link from "next/link";

/** Hàng nút đổi kiểu xem trong cùng một trang chấm công, rộng bằng nhau. */
export default function ViewLinks({ links }: { links: Array<{ label: string; href: string; isCurrent: boolean }> }) {
  return (
    <nav aria-label="Kiểu xem" className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:inline-grid">
      {links.map(({ label, href, isCurrent }) => (
        <Link
          key={label}
          href={href}
          prefetch={false}
          aria-current={isCurrent ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center rounded-lg px-2 text-center sm:px-4 text-sm font-semibold mouse:min-h-10 ${
            isCurrent ? "bg-white text-brand shadow-xs" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
