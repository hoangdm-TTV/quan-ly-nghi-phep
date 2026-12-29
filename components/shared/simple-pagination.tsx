import Link from "next/link";
import type { ReactNode } from "react";

type Props = {
  page: number;
  hasNext: boolean;
  /** Tạo link cho số trang. Component này là server component nên được truyền hàm. */
  hrefFor: (page: number) => string;
  /** Dòng mô tả bên trái (vd: "Trang 2 · 40 đơn"). Bỏ trống thì chỉ hiện nút. */
  summary?: ReactNode;
  /** "bar": khung bo tròn riêng; "footer": chân bảng, nút canh phải. */
  variant?: "bar" | "footer";
};

const BUTTON_CLASS =
  "inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold text-slate-700 mouse:h-8 sm:px-3 sm:text-xs";

/** Phân trang Trước/Tiếp dựa trên hasNext (không cần tổng số bản ghi). */
export default function SimplePagination({
  page,
  hasNext,
  hrefFor,
  summary,
  variant = "bar",
}: Props) {
  const buttons = (
    <div className="flex gap-2">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} className={BUTTON_CLASS}>
          Trước
        </Link>
      )}
      {hasNext && (
        <Link href={hrefFor(page + 1)} className={BUTTON_CLASS}>
          Tiếp
        </Link>
      )}
    </div>
  );

  if (variant === "footer") {
    return (
      <footer className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3">
        {buttons}
      </footer>
    );
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
      <span className="text-slate-600">{summary}</span>
      {buttons}
    </div>
  );
}
