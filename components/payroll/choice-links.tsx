import Link from "next/link";

/** Hàng nút chọn phòng ban hoặc chức vụ, tự xuống dòng trên điện thoại. */
export default function ChoiceLinks({
  label,
  choices,
}: {
  label: string;
  choices: Array<{ key: string; label: string; note?: string; href: string; isCurrent: boolean }>;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {choices.map((choice) => (
        <Link
          key={choice.key}
          href={choice.href}
          prefetch={false}
          aria-current={choice.isCurrent ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold mouse:min-h-10 ${
            choice.isCurrent
              ? "border-brand bg-emerald-50 text-brand"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          {choice.label}
          {choice.note && <span className="ml-1.5 text-xs font-normal text-slate-500">{choice.note}</span>}
        </Link>
      ))}
    </nav>
  );
}
