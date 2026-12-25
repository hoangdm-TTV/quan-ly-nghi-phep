"use client";

import type { ComponentType } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Bọc form lọc để nạp lại giá trị theo URL (lọc, Xóa lọc, Back/Forward). Cần vì
 * next/form chuyển trang mềm nên state cũ của form không tự mất.
 *
 * Key gồm cả hai phần:
 * - giá trị lọc trong props: khi Back/Forward, props của trang đến SAU useSearchParams,
 *   chỉ dựa vào URL thì form dựng lại với giá trị cũ;
 * - URL: server có thể đưa giá trị sai về mặc định nên props không đổi dù form đã đổi.
 */
export default function remountOnUrlChange<P extends object>(
  FilterForm: ComponentType<P>,
  getFilterValues: (props: P) => unknown[],
) {
  return function UrlKeyedFilterForm(props: P) {
    const url = useSearchParams().toString();
    return (
      <FilterForm
        key={JSON.stringify([url, ...getFilterValues(props)])}
        {...props}
      />
    );
  };
}
