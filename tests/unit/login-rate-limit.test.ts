import { beforeEach, describe, expect, it, vi } from "vitest";

/** Bảng login_rate_limits giả trong bộ nhớ: hiểu đúng các câu lệnh của login-rate-limit.ts. */
const h = vi.hoisted(() => {
  const table = new Map<string, { count: number; startedAt: number }>();
  const statements: string[] = [];
  const WINDOW_MS = 15 * 60_000;
  const query = async (sql: string, params: unknown[] = []) => {
    const text = sql.trim();
    statements.push(text);
    const now = Date.now();
    const keys = [params[0]].flat() as string[];
    if (text.startsWith("SELECT rate_key")) {
      const rows = keys.flatMap((key) => {
        const row = table.get(key);
        return row && row.startedAt > now - WINDOW_MS
          ? [{ rate_key: key, failed_attempts: row.count }]
          : [];
      });
      return { rows };
    }
    if (text.startsWith("INSERT INTO login_rate_limits")) {
      for (const key of keys) {
        const row = table.get(key);
        if (row && row.startedAt > now - WINDOW_MS) row.count += 1;
        else table.set(key, { count: 1, startedAt: now });
      }
    } else if (text.startsWith("DELETE FROM login_rate_limits WHERE rate_key =")) {
      keys.forEach((key) => table.delete(key));
    } else if (text.startsWith("SELECT password_hash")) {
      return { rows: [{ password_hash: "hash:dung-mat-khau", login_username: "user1" }] };
    }
    return { rows: [] };
  };
  return {
    table,
    statements,
    query,
    headers: new Map<string, string>(),
    verifyPassword: vi.fn(),
  };
});

vi.mock("@/lib/db/pool", () => ({
  pool: { query: h.query, connect: async () => ({ query: h.query, release: () => undefined }) },
  query: h.query,
}));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (name: string) => h.headers.get(name) ?? null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/db/queries/users", () => ({
  getUserByLogin: async (name: string) =>
    name.startsWith("user")
      ? {
          id: name,
          login_username: name,
          password_hash: "hash:dung-mat-khau",
          is_active: true,
          employment_status: "ACTIVE",
        }
      : null,
}));
vi.mock("@/lib/auth/password", () => ({
  verifyPassword: h.verifyPassword,
  hashPassword: async (password: string) => `hash:${password}`,
}));
vi.mock("@/lib/auth/session", () => ({
  createSession: async () => ({ sessionId: "s", expiresAt: new Date() }),
  setSessionCookie: async () => undefined,
  deleteSession: async () => undefined,
  clearSessionCookie: async () => undefined,
  getSessionIdFromCookie: async () => null,
}));
vi.mock("@/lib/auth/permissions", () => ({
  getCurrentUser: async () => null,
  requireAuth: async () => ({ id: "user1" }),
}));
vi.mock("@/lib/notifications/web-push-service", () => ({ removePushSubscription: async () => undefined }));

import { loginAction } from "@/lib/auth/actions";
import { changePasswordAction } from "@/lib/profile/actions";
import { parseTrustedProxyHops, resolveClientIp } from "@/lib/auth/client-ip";
import {
  loginIpRateKey,
  loginRateKey,
  passwordChangeRateLimit,
  RATE_LIMITED_MESSAGE,
} from "@/lib/auth/login-rate-limit";

const RIGHT = "dung-mat-khau";
const WRONG = "sai-mat-khau";
const WRONG_LOGIN = "Tên đăng nhập hoặc mật khẩu không chính xác";
const OFFICE_IP = "203.0.113.7";

function form(values: Record<string, string>) {
  const data = new FormData();
  Object.entries(values).forEach(([key, value]) => data.set(key, value));
  return data;
}
/** Trả về thông báo lỗi, hoặc "OK" nếu đăng nhập thành công (redirect về "/"). */
async function login(identifier: string, password: string) {
  try {
    return (await loginAction(null, form({ identifier, password }))).error;
  } catch (error) {
    if ((error as Error).message === "REDIRECT /") return "OK";
    throw error;
  }
}
const changePassword = (currentPassword: string) =>
  changePasswordAction(
    null,
    form({ currentPassword, newPassword: "mat-khau-moi", confirmPassword: "mat-khau-moi" }),
  );
const countOf = (key: string) => h.table.get(key)?.count ?? 0;

beforeEach(() => {
  h.table.clear();
  h.statements.length = 0;
  h.headers.clear();
  h.headers.set("x-real-ip", OFFICE_IP);
  h.verifyPassword.mockReset();
  h.verifyPassword.mockImplementation(
    async (password: string, hash: string) => hash === `hash:${password}`,
  );
  vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
  return () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  };
});

describe("lấy IP người dùng", () => {
  const ip = (values: Record<string, string>, hops: number) =>
    resolveClientIp(new Headers(values), hops);

  it("TRUSTED_PROXY_HOPS trống hoặc không hợp lệ → 0", () => {
    for (const value of [undefined, "", " ", "abc", "-1", "1.5", "1e1"]) {
      expect(parseTrustedProxyHops(value)).toBe(0);
    }
    expect(parseTrustedProxyHops(" 2 ")).toBe(2);
  });

  it("0: không tin X-Forwarded-For, dùng X-Real-IP, không có thì unknown", () => {
    expect(ip({ "x-forwarded-for": "1.1.1.1", "x-real-ip": "2.2.2.2" }, 0)).toBe("2.2.2.2");
    expect(ip({ "x-forwarded-for": "1.1.1.1" }, 0)).toBe("unknown");
    expect(ip({}, 0)).toBe("unknown");
  });

  it("N: lấy phần tử thứ N từ cuối, bỏ qua phần client tự điền ở đầu", () => {
    const headers = { "x-forwarded-for": "6.6.6.6, 203.0.113.7,10.0.0.1" };
    expect(ip(headers, 1)).toBe("10.0.0.1");
    expect(ip(headers, 2)).toBe("203.0.113.7");
  });

  it("chuỗi ngắn hơn N hoặc thiếu header → unknown, không lùi về X-Real-IP", () => {
    expect(ip({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "7.7.7.7" }, 2)).toBe("unknown");
    expect(ip({ "x-real-ip": "7.7.7.7" }, 1)).toBe("unknown");
  });
});

describe("đếm số lần đăng nhập sai", () => {
  it("40 người cùng IP đăng nhập đúng: không ai bị chặn, không ghi bộ đếm", async () => {
    for (let i = 0; i < 40; i++) expect(await login(`user${i}`, RIGHT)).toBe("OK");
    expect(h.table.size).toBe(0);
  });

  it("sai 8 lần: lần 9 báo thử quá nhiều, không kiểm tra mật khẩu, không cộng thêm", async () => {
    for (let i = 0; i < 8; i++) expect(await login("user1", WRONG)).toBe(WRONG_LOGIN);
    h.verifyPassword.mockClear();
    expect(await login("user1", RIGHT)).toBe(RATE_LIMITED_MESSAGE);
    expect(h.verifyPassword).not.toHaveBeenCalled();
    expect(countOf(loginRateKey("user1"))).toBe(8);
    // Đồng nghiệp cùng IP không bị ảnh hưởng.
    expect(await login("user2", RIGHT)).toBe("OK");
  });

  it("30 lần sai từ một IP trên nhiều tài khoản thì chặn IP đó", async () => {
    for (let i = 0; i < 30; i++) expect(await login(`user${i}`, WRONG)).toBe(WRONG_LOGIN);
    expect(await login("user99", RIGHT)).toBe(RATE_LIMITED_MESSAGE);
    h.headers.set("x-real-ip", "198.51.100.1");
    expect(await login("user99", RIGHT)).toBe("OK");
  });

  it("đăng nhập đúng xoá bộ đếm tài khoản nhưng giữ bộ đếm IP", async () => {
    await login("user1", WRONG);
    await login("user1", RIGHT);
    expect(countOf(loginRateKey("user1"))).toBe(0);
    expect(countOf(loginIpRateKey(OFFICE_IP))).toBe(1);
  });

  it("không rõ IP: không chặn chung cả công ty", async () => {
    h.headers.clear();
    for (let i = 0; i < 31; i++) await login(`user${i}`, WRONG);
    expect(await login("user99", RIGHT)).toBe("OK");
    expect(countOf(loginIpRateKey("unknown"))).toBe(0);
  });

  it("đổi X-Forwarded-For giả không vượt được giới hạn", async () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    for (let i = 0; i < 8; i++) {
      h.headers.set("x-forwarded-for", `6.6.6.${i}, ${OFFICE_IP}`);
      await login("user1", WRONG);
    }
    h.headers.set("x-forwarded-for", `6.6.6.99, ${OFFICE_IP}`);
    expect(await login("user1", RIGHT)).toBe(RATE_LIMITED_MESSAGE);
  });

  it("tài khoản không tồn tại vẫn chạy bcrypt với hash giả và được đếm", async () => {
    expect(await login("khong-co", WRONG)).toBe(WRONG_LOGIN);
    expect(h.verifyPassword).toHaveBeenCalledWith(WRONG, expect.stringMatching(/^\$2a\$10\$/));
    expect(countOf(loginRateKey("khong-co"))).toBe(1);
  });

  it("hết 15 phút thì thử lại được, đếm lại từ 1", async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 8; i++) await login("user1", WRONG);
    vi.advanceTimersByTime(15 * 60_000);
    expect(await login("user1", WRONG)).toBe(WRONG_LOGIN);
    expect(countOf(loginRateKey("user1"))).toBe(1);
  });
});

describe("giới hạn thử mật khẩu hiện tại khi đổi mật khẩu", () => {
  const { key } = passwordChangeRateLimit("user1");

  it("sai 5 lần thì lần 6 bị chặn dù nhập đúng; không đụng bộ đếm đăng nhập", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await changePassword(WRONG)).error).toBe("Mật khẩu hiện tại không chính xác.");
      // Lần đếm phải được COMMIT, nếu ROLLBACK thì mất.
      expect(h.statements.at(-1)).toBe("COMMIT");
    }
    expect((await changePassword(RIGHT)).error).toBe(RATE_LIMITED_MESSAGE);
    expect(h.statements.some((sql) => sql.startsWith("UPDATE users"))).toBe(false);
    expect([...h.table.keys()]).toEqual([key]);
  });

  it("đổi thành công thì xoá bộ đếm", async () => {
    await changePassword(WRONG);
    expect(countOf(key)).toBe(1);
    expect(await changePassword(RIGHT)).toEqual({ success: true });
    expect(countOf(key)).toBe(0);
  });
});
