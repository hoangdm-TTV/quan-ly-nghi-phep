/** Đúng dạng "yyyy-mm-dd" và là ngày có thật (loại 2026-02-30...). */
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/** Đọc ngày từ tham số URL: trả lại chính giá trị đó, hoặc undefined nếu không hợp lệ. */
export function validDate(value: string | null | undefined): string | undefined {
  return value && isRealDate(value) ? value : undefined;
}
