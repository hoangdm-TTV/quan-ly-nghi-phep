import { query } from "./pool";

/** Mỗi đợt nhỏ để không giữ khóa lâu và không chạm giới hạn 15 giây mỗi câu lệnh. */
const BATCH_SIZE = 200;

/**
 * Chạy lặp một câu lệnh dọn dữ liệu cho tới khi hết, trả về tổng số dòng đã dọn. Câu lệnh phải tự giới hạn mỗi đợt
 * bằng `LIMIT` ở tham số ngay sau `params`, và không chọn lại dòng đã dọn.
 */
export async function runInBatches(sql: string, params: unknown[] = []): Promise<number> {
  let total = 0;
  for (;;) {
    const { rowCount } = await query(sql, [...params, BATCH_SIZE]);
    total += rowCount ?? 0;
    if ((rowCount ?? 0) < BATCH_SIZE) return total;
  }
}
