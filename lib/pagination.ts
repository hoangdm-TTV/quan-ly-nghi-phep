/** Số dòng mỗi trang, đúng các lựa chọn của `PaginationControls`. */
export const PAGE_SIZES = [10, 20, 50];
export const DEFAULT_PAGE_SIZE = 20;

export type PageParams = { page?: string; pageSize?: string };
export type PageRequest = { page: number; pageSize: number };

/** Đọc trang và số dòng từ URL; giá trị lạ thì về mặc định. */
export function parsePageRequest({ page, pageSize }: PageParams): PageRequest {
  const size = Number(pageSize);
  return {
    page: Math.max(1, Math.trunc(Number(page)) || 1),
    pageSize: PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
}

/**
 * Vị trí trang khi đã biết tổng số dòng; trang vượt quá (vd. vừa duyệt hết trang cuối) thì về trang cuối.
 * `controls` truyền thẳng cho PaginationControls, `rowLimit` cho truy vấn.
 */
export function pageOf({ page: requested, pageSize }: PageRequest, total: number) {
  const page = Math.min(requested, Math.max(1, Math.ceil(total / pageSize)));
  return {
    controls: { page, pageSize, total, hasNext: page * pageSize < total },
    rowLimit: { limit: pageSize, offset: (page - 1) * pageSize },
  };
}

/** Cắt danh sách đã đọc sẵn. */
export function paginate<T>(rows: T[], request: PageRequest) {
  const { controls, rowLimit } = pageOf(request, rows.length);
  return { items: rows.slice(rowLimit.offset, rowLimit.offset + rowLimit.limit), controls };
}
