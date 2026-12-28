/**
 * Thay phần của Next chỉ có trong một request thật. Mọi thứ khác (session, phân quyền,
 * transaction, SQL) chạy code thật trên DB test.
 */
import { vi } from "vitest";

const { cookieJar } = vi.hoisted(() => {
  const jar = new Map<string, string>();
  (globalThis as { __testCookies?: Map<string, string> }).__testCookies = jar;
  return { cookieJar: jar };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) =>
      cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined,
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
// Web Push chạy trong after(); bỏ qua để không bao giờ gửi ra ngoài.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: vi.fn(),
}));
