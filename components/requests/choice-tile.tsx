import type { ReactNode } from "react";

/** Một lựa chọn dạng ô bấm (radio ẩn) để xếp 2–3 ô trên một hàng ở điện thoại. */
export default function ChoiceTile({
  name,
  value,
  checked,
  onSelect,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={`relative flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-1 py-2 text-center text-sm focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-1 ${
        checked
          ? "border-brand bg-emerald-50 font-bold text-brand"
          : "border-slate-200 bg-white text-slate-700"
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onSelect}
        className="sr-only"
      />
      {children}
    </label>
  );
}
