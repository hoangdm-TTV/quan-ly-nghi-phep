import type { PoolClient } from "pg";
import { pool } from "./pool";

/**
 * Chạy `fn` trong một transaction: tự BEGIN, COMMIT khi `fn` trả về, ROLLBACK khi `fn` ném lỗi,
 * và luôn trả kết nối về pool.
 *
 * - Trả về sớm (vd. `{ error }`) vẫn COMMIT: chỉ làm vậy khi CHƯA ghi gì. Đã ghi mà muốn huỷ thì ném lỗi.
 * - Trong `fn` mọi truy vấn phải đi qua `client`. Gọi `pool`/`query()` không kèm client là lấy
 *   thêm kết nối thứ 2 trong khi đang giữ khoá, nhiều người thao tác cùng lúc sẽ cạn pool.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let brokenConnection: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      // Không ROLLBACK được: bỏ hẳn kết nối, không trả về pool khi transaction có thể còn mở.
      brokenConnection =
        rollbackError instanceof Error ? rollbackError : new Error("ROLLBACK failed.");
    }
    throw error;
  } finally {
    client.release(brokenConnection);
  }
}
