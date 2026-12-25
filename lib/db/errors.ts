/**
 * Lỗi database an toàn để ném ra ngoài lib/db: chỉ giữ mã lỗi (SQLSTATE) và tên ràng buộc
 * để nơi gọi xử lý. Cố ý KHÔNG giữ message/detail/câu SQL/lỗi gốc (`cause`) vì chúng có thể
 * chứa dữ liệu người dùng hoặc thông tin kết nối.
 */
export class DbError extends Error {
  readonly code?: string;
  readonly constraint?: string;

  constructor(source: unknown) {
    super("Database query failed.");
    this.name = "DbError";
    const { code, constraint } = (source ?? {}) as { code?: unknown; constraint?: unknown };
    if (typeof code === "string") this.code = code;
    if (typeof constraint === "string") this.constraint = constraint;
  }
}
