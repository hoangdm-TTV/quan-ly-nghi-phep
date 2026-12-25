import { Pool, PoolClient, PoolConfig, QueryResult, QueryResultRow } from "pg";
import { DbError } from "./errors";

// Đảm bảo module database chỉ được chạy ở server
if (typeof window !== "undefined") {
  throw new Error("Database module can only be executed on the server.");
}

const connectionString = process.env.DATABASE_URL;

const poolConfig: PoolConfig = connectionString
  ? { connectionString }
  : {
      host: process.env.PGHOST || "localhost",
      port: process.env.PGPORT ? parseInt(process.env.PGPORT, 10) : 5432,
      database: process.env.PGDATABASE || "quan_ly_nghi_phep",
      user: process.env.PGUSER || "postgres",
      password: process.env.PGPASSWORD,
    };

// Sử dụng globalThis để giữ singleton connection pool trong môi trường Next.js development (hot reload)
declare global {
  var __pgPool: Pool | undefined;
}

const DEFAULT_POOL_MAX = 10;

/** Số kết nối tối đa của pool, chỉnh qua PG_POOL_MAX; bỏ trống hoặc không hợp lệ thì dùng 10. */
function getPoolMax(): number {
  const raw = process.env.PG_POOL_MAX?.trim();
  if (!raw) return DEFAULT_POOL_MAX;
  const value = Number(raw);
  if (Number.isInteger(value) && value > 0) return value;
  console.warn(`[DB] PG_POOL_MAX không hợp lệ, dùng mặc định ${DEFAULT_POOL_MAX}.`);
  return DEFAULT_POOL_MAX;
}

function createPool(): Pool {
  const newPool = new Pool({
    ...poolConfig,
    max: getPoolMax(),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    // PostgreSQL tự huỷ câu lệnh chạy quá lâu (tính cả thời gian chờ khoá)...
    statement_timeout: 15000,
    // ...và ngắt kết nối mở transaction rồi bỏ đó, để nhả khoá hàng.
    idle_in_transaction_session_timeout: 30000,
  });
  // Kết nối bị PostgreSQL ngắt lúc không chạy câu lệnh nào sẽ phát sự kiện "error"; không có
  // nơi nghe thì Node dừng cả tiến trình. Pool tự loại kết nối hỏng nên ở đây chỉ cần ghi log.
  newPool.on("connect", (client) => {
    client.on("error", (error) => {
      console.error("[DB Connection Error]", { code: (error as { code?: string }).code });
    });
  });
  newPool.on("error", () => {});
  return newPool;
}

export const pool = globalThis.__pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalThis.__pgPool = pool;
}

/**
 * Hàm truy vấn database có tham số ($1, $2...) chống SQL Injection
 * Lỗi ném ra là DbError: chỉ giữ code/constraint, không lộ connection string hay dữ liệu.
 * Đang ở trong transaction thì phải truyền `client` vào `db` (xem withTransaction).
 */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[],
  db: Pool | PoolClient = pool,
): Promise<QueryResult<T>> {
  const start = Date.now();
  try {
    const res = await db.query<T>(text, params);
    return res;
  } catch (error) {
    // Không log connection string, chỉ log thông điệp lỗi kỹ thuật nội bộ phía server
    console.error("[DB Error]", {
      code: (error as { code?: string }).code,
      duration: `${Date.now() - start}ms`,
    });
    throw new DbError(error);
  }
}
