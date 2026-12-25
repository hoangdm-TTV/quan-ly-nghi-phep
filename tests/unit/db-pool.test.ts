import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PoolClient } from "pg";

const { poolQuery, connect, poolConfigs, listeners } = vi.hoisted(() => ({
  poolQuery: vi.fn(),
  connect: vi.fn(),
  poolConfigs: [] as Record<string, unknown>[],
  listeners: {} as Record<string, (arg: unknown) => void>,
}));

vi.mock("pg", () => ({
  Pool: class {
    query = poolQuery;
    connect = connect;
    constructor(config: Record<string, unknown>) {
      poolConfigs.push(config);
    }
    on(event: string, listener: (arg: unknown) => void) {
      listeners[event] = listener;
    }
  },
}));

function pgError(code: string, extra: Record<string, unknown> = {}) {
  return Object.assign(new Error("mật khẩu bí mật trong message"), { code, ...extra });
}

/** Client giả: ghi lại câu lệnh; `failOn` = câu lệnh sẽ báo lỗi. */
function fakeClient(failOn: Record<string, Error> = {}) {
  const statements: string[] = [];
  const release = vi.fn();
  const client = {
    query: vi.fn(async (sql: string) => {
      statements.push(sql);
      if (failOn[sql]) throw failOn[sql];
      return { rows: [{ id: "u1", exists: true }], rowCount: 1 };
    }),
    release,
  } as unknown as PoolClient;
  return { client, statements, release };
}

async function loadPool(env: Record<string, string> = {}) {
  vi.resetModules();
  globalThis.__pgPool = undefined;
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const loaded = await import("@/lib/db/pool");
  vi.unstubAllEnvs();
  return loaded;
}

beforeEach(async () => {
  poolQuery.mockReset();
  connect.mockReset();
  poolConfigs.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("cấu hình pool", () => {
  it.each([
    ["", 10],
    ["25", 25],
    ["0", 10],
    ["-3", 10],
    ["2.5", 10],
    ["abc", 10],
  ])("PG_POOL_MAX=%j → max %i", async (value, max) => {
    await loadPool({ PG_POOL_MAX: value });
    expect(poolConfigs[0]).toMatchObject({
      max,
      statement_timeout: 15000,
      idle_in_transaction_session_timeout: 30000,
    });
  });

  it("có nơi nghe lỗi kết nối, chỉ ghi mã lỗi", async () => {
    await loadPool();
    let onError: ((error: Error) => void) | undefined;
    listeners.connect({ on: (_event: string, fn: (error: Error) => void) => (onError = fn) });
    onError?.(pgError("25P03"));
    expect(console.error).toHaveBeenCalledWith("[DB Connection Error]", { code: "25P03" });
    expect(listeners.error).toBeTypeOf("function");
  });
});

describe("query() và DbError", () => {
  it("giữ code + constraint, không lộ message/detail/lỗi gốc", async () => {
    const { query } = await loadPool();
    poolQuery.mockRejectedValue(
      pgError("23505", { constraint: "users_email_key", detail: "Key (email)=(a@b.c)", table: "users" }),
    );
    const error = await query("SELECT 1").catch((e: unknown) => e);
    expect(error).toMatchObject({
      name: "DbError",
      message: "Database query failed.",
      code: "23505",
      constraint: "users_email_key",
    });
    expect(Object.keys(error as object).sort()).toEqual(["code", "constraint", "name"]);
    expect((error as Error).cause).toBeUndefined();
    expect((error as Error).stack).not.toContain("bí mật");
  });

  it("truyền client thì hàm query người dùng không lấy thêm kết nối từ pool", async () => {
    await loadPool();
    const users = await import("@/lib/db/queries/users");
    const { client, statements } = fakeClient();
    await users.getSafeUserById("u1", client);
    await users.hasActiveManagerForDepartment("d1", client);
    expect(statements).toHaveLength(2);
    expect(poolQuery).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("withTransaction", () => {
  async function setup(failOn?: Record<string, Error>) {
    await loadPool();
    const { withTransaction } = await import("@/lib/db/transaction");
    const fake = fakeClient(failOn);
    connect.mockResolvedValue(fake.client);
    return { withTransaction, ...fake };
  }

  it("thành công: BEGIN → COMMIT, trả kết quả và trả kết nối", async () => {
    const { withTransaction, statements, release } = await setup();
    await expect(withTransaction(async (c) => { await c.query("A"); return 7; })).resolves.toBe(7);
    expect(statements).toEqual(["BEGIN", "A", "COMMIT"]);
    expect(release).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it("lỗi: ROLLBACK, ném lại đúng lỗi gốc và trả kết nối", async () => {
    const boom = pgError("23514");
    const { withTransaction, statements, release } = await setup({ A: boom });
    await expect(withTransaction((c) => c.query("A"))).rejects.toBe(boom);
    expect(statements).toEqual(["BEGIN", "A", "ROLLBACK"]);
    expect(release).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it("ROLLBACK cũng lỗi: vẫn ném lỗi gốc và bỏ hẳn kết nối", async () => {
    const boom = pgError("57014");
    const dead = new Error("connection closed");
    const { withTransaction, release } = await setup({ A: boom, ROLLBACK: dead });
    await expect(withTransaction((c) => c.query("A"))).rejects.toBe(boom);
    expect(release).toHaveBeenCalledExactlyOnceWith(dead);
  });
});

describe("insertChatLog khi chưa chạy migration 017", () => {
  const input = { userId: "u1", userRoles: ["STAFF"], question: "q", status: "ok" as const, attempts: [], totalMs: 1 };

  it("42703 (thiếu cột) → ghi lại theo cột cũ", async () => {
    await loadPool();
    const { insertChatLog } = await import("@/lib/assistant/chat-log");
    poolQuery.mockRejectedValueOnce(pgError("42703")).mockResolvedValueOnce({ rows: [{ id: "log1" }] });
    await expect(insertChatLog(input)).resolves.toBe("log1");
    expect(poolQuery).toHaveBeenCalledTimes(2);
    expect(poolQuery.mock.calls[1][0]).not.toContain("tool_calls");
    expect(poolQuery.mock.calls[1][1]).toHaveLength(14);
  });

  it("lỗi khác → không ghi lại, trả null", async () => {
    await loadPool();
    const { insertChatLog } = await import("@/lib/assistant/chat-log");
    poolQuery.mockRejectedValue(pgError("23503"));
    await expect(insertChatLog(input)).resolves.toBeNull();
    expect(poolQuery).toHaveBeenCalledTimes(1);
  });
});
