"use client";

import Form from "next/form";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PAGE_SIZES } from "@/lib/pagination";

type Props = {
  basePath: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
  hasNext: boolean;
  /** id của danh sách nằm giữa trang: chuyển trang thì cuộn tới đó thay vì lên đầu. */
  hash?: string;
  /** Danh sách là các thẻ rời, không có khung chung: thanh tự có khung riêng. */
  standalone?: boolean;
};

type PageItem = number | "ellipsis-left" | "ellipsis-right";

function buildHref(
  basePath: string,
  params: Record<string, string | undefined>,
  page: number,
  pageSize: number,
  hash?: string,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  query.set("page", String(Math.max(1, page)));
  query.set("pageSize", String(pageSize));
  return `${basePath}?${query.toString()}${hash ? `#${hash}` : ""}`;
}

function getPageItems(currentPage: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis-right", totalPages];
  }

  if (currentPage >= totalPages - 3) {
    return [1, "ellipsis-left", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }

  return [1, "ellipsis-left", currentPage - 1, currentPage, currentPage + 1, "ellipsis-right", totalPages];
}

/** Bản cho điện thoại: đầu, trang hiện tại, cuối; vừa một hàng ở màn hình 360px với nút 44px. */
function getCompactPageItems(currentPage: number, totalPages: number): PageItem[] {
  if (totalPages <= 4) return getPageItems(currentPage, totalPages);
  if (currentPage <= 2) return [1, 2, "ellipsis-right", totalPages];
  if (currentPage >= totalPages - 1) return [1, "ellipsis-left", totalPages - 1, totalPages];
  return [1, "ellipsis-left", currentPage, "ellipsis-right", totalPages];
}

const STEP_CLASS = "h-11 min-w-11 items-center justify-center gap-0.5 rounded-md border px-2 mouse:h-8 mouse:min-w-0 text-xs font-semibold transition";
const stepTone = (disabled: boolean) =>
  disabled
    ? "pointer-events-none border-slate-200 bg-slate-50 text-slate-300"
    : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100";

export default function PaginationControls({
  basePath,
  params,
  page,
  pageSize,
  total,
  hasNext,
  hash,
  standalone = false,
}: Props) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hrefOf = (target: number) => buildHref(basePath, params, target, pageSize, hash);
  const sizeId = `${basePath.replace(/[^a-z]/gi, "")}-page-size`;

  const renderItems = (items: PageItem[]) =>
    items.map((item) =>
      typeof item === "string" ? (
        <span key={item} className="inline-flex h-11 min-w-7 items-center justify-center px-0.5 mouse:h-8 text-xs font-semibold text-slate-500">
          ...
        </span>
      ) : (
        <Link
          prefetch={false}
          key={item}
          aria-current={item === page ? "page" : undefined}
          className={`inline-flex h-11 min-w-11 items-center justify-center rounded-md border px-1.5 mouse:h-8 mouse:min-w-7 text-xs font-semibold transition ${item === page ? "border-slate-800 bg-slate-800 text-white shadow-sm" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"}`}
          href={hrefOf(item)}
        >
          {item}
        </Link>
      ),
    );

  return (
    <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-2 border-slate-200 px-3 py-3 sm:px-4 ${standalone ? "rounded-2xl border bg-white" : "border-t bg-slate-50/70"}`}>
      <p className="mr-auto text-[11px] text-slate-500 sm:text-xs">
        Hiển thị {total === 0 ? 0 : (page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} trong {total.toLocaleString("vi-VN")} kết quả
      </p>

      {/* Ít hơn cỡ trang nhỏ nhất thì đổi số dòng không có tác dụng gì. */}
      {total > PAGE_SIZES[0] && (
        <Form key={pageSize} action={basePath} prefetch={false}>
          {Object.entries(params).map(([key, value]) =>
            value ? <input key={key} type="hidden" name={key} value={value} /> : null,
          )}
          <input type="hidden" name="page" value="1" />
          <label className="sr-only" htmlFor={sizeId}>
            Số dòng mỗi trang
          </label>
          <select
            id={sizeId}
            name="pageSize"
            defaultValue={pageSize}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
            className="h-11 rounded-md border border-slate-300 bg-white px-2 text-xs mouse:h-8 font-semibold text-slate-700 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-100"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size} / trang</option>
            ))}
          </select>
        </Form>
      )}

      {totalPages > 1 && (
        <nav aria-label="Phân trang" className="flex w-full flex-wrap items-center justify-center gap-1 sm:w-auto sm:justify-end">
          <Link prefetch={false} aria-label="Trang đầu" aria-disabled={page <= 1} className={`hidden sm:inline-flex ${STEP_CLASS} ${stepTone(page <= 1)}`} href={hrefOf(1)}>
            « Đầu
          </Link>
          <Link prefetch={false} aria-label="Trang trước" aria-disabled={page <= 1} className={`inline-flex ${STEP_CLASS} ${stepTone(page <= 1)}`} href={hrefOf(page - 1)}>
            <ChevronLeft className="h-3.5 w-3.5" /><span className="hidden sm:inline">Trước</span>
          </Link>
          <div className="flex gap-1 sm:hidden">{renderItems(getCompactPageItems(page, totalPages))}</div>
          <div className="hidden gap-1 sm:flex">{renderItems(getPageItems(page, totalPages))}</div>
          <Link prefetch={false} aria-label="Trang sau" aria-disabled={!hasNext} className={`inline-flex ${STEP_CLASS} ${stepTone(!hasNext)}`} href={hrefOf(page + 1)}>
            <span className="hidden sm:inline">Sau</span><ChevronRight className="h-3.5 w-3.5" />
          </Link>
          <Link prefetch={false} aria-label="Trang cuối" aria-disabled={!hasNext} className={`hidden sm:inline-flex ${STEP_CLASS} ${stepTone(!hasNext)}`} href={hrefOf(totalPages)}>
            Cuối »
          </Link>
        </nav>
      )}
    </div>
  );
}
