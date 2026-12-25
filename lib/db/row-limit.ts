/** Phân trang (tối đa 100 dòng/trang, lấy dư 1 dòng để biết còn trang sau) hoặc chặn cứng số dòng. */
export type RowLimit = { limit: number; offset: number } | { maxRows: number };

/** Thêm tham số vào `params` và trả về mệnh đề LIMIT tương ứng; không truyền thì không giới hạn. */
export function pushRowLimit(params: unknown[], rowLimit?: RowLimit): string {
  if (!rowLimit) return "";
  if ("maxRows" in rowLimit) return `LIMIT $${params.push(rowLimit.maxRows)}`;
  const limit = params.push(Math.min(100, rowLimit.limit) + 1);
  const offset = params.push(Math.max(0, rowLimit.offset));
  return `LIMIT $${limit} OFFSET $${offset}`;
}
