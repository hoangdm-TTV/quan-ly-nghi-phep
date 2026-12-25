/** Số ngày tối đa của một lần xuất, tính cả ngày đầu và ngày cuối (đủ một năm nhuận). */
export const MAX_EXPORT_DAYS = 366;

/** Trả về lý do khoảng ngày xuất báo cáo không hợp lệ, hoặc null nếu dùng được ("YYYY-MM-DD"). */
export function getExportRangeError(fromDate?: string, toDate?: string): string | null {
  if (!fromDate || !toDate) return "Hãy chọn đủ từ ngày và đến ngày để xuất báo cáo.";
  if (fromDate > toDate) return "Từ ngày không được sau đến ngày.";
  const days = (Date.parse(toDate) - Date.parse(fromDate)) / 86_400_000 + 1;
  return days > MAX_EXPORT_DAYS
    ? `Mỗi lần xuất tối đa ${MAX_EXPORT_DAYS} ngày. Hãy thu hẹp khoảng ngày.`
    : null;
}
