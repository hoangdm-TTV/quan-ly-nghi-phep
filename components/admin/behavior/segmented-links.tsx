import Link from "next/link";

/** Dãy lựa chọn dạng nút bấm liền nhau, mỗi nút là một đường dẫn. */
export default function SegmentedLinks({
  label,
  items,
}: {
  label: string;
  items: Array<{ label: string; href: string; active: boolean }>;
}) {
  return (
    <nav
      aria-label={label}
      className="grid w-full grid-cols-3 rounded-xl border border-slate-200 bg-slate-50 p-1 sm:flex sm:w-fit"
    >
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          scroll={false}
          aria-current={item.active ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg px-2 text-sm font-medium mouse:min-h-9 sm:px-3 ${
            item.active ? "bg-white text-emerald-800 shadow-xs" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
