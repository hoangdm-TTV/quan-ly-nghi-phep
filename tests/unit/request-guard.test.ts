import { afterEach, describe, expect, it, vi } from "vitest";
import { DEV_TUNNEL_HOST } from "@/lib/http/allowed-origins.mjs";
import {
  guardMutationRequest,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/http/request-guard";

vi.mock("server-only", () => ({}));

/** Trình duyệt cũ: có Origin nhưng không gửi Sec-Fetch-Site. */
function requestFrom(originHost: string) {
  return new Request("https://app.example.com/api/x", {
    method: "POST",
    headers: { origin: `https://${originHost}`, host: "app.example.com" },
  });
}

describe("isSameOriginRequest: host ngoài được chấp nhận", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("production từ chối tunnel phát triển", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SERVER_ACTION_ALLOWED_ORIGINS", "");
    expect(isSameOriginRequest(requestFrom(DEV_TUNNEL_HOST))).toBe(false);
    expect(isSameOriginRequest(requestFrom("app.example.com"))).toBe(true);
  });

  it("production nhận đúng host trong SERVER_ACTION_ALLOWED_ORIGINS", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SERVER_ACTION_ALLOWED_ORIGINS", " Proxy.example.com , b.example.com");
    expect(isSameOriginRequest(requestFrom("proxy.example.com"))).toBe(true);
    expect(isSameOriginRequest(requestFrom("evil.example.com"))).toBe(false);
  });

  it("development nhận tunnel của dự án", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(isSameOriginRequest(requestFrom(DEV_TUNNEL_HOST))).toBe(true);
  });
});

describe("isSameOriginRequest: header", () => {
  const check = (headers: Record<string, string>) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SERVER_ACTION_ALLOWED_ORIGINS", "");
    return isSameOriginRequest(new Request("https://app.example.com/api/x", { method: "POST", headers }));
  };
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["same-origin", true],
    ["none", true],
    ["same-site", false],
    ["cross-site", false],
    ["gia-tri-la", false],
  ])("Sec-Fetch-Site: %s → %s", (value, expected) => {
    expect(check({ "sec-fetch-site": value })).toBe(expected);
  });

  it("có Sec-Fetch-Site thì bỏ qua Origin", () => {
    const host = "app.example.com";
    expect(check({ "sec-fetch-site": "cross-site", origin: `https://${host}`, host })).toBe(false);
    expect(check({ "sec-fetch-site": "same-origin", origin: "https://evil.example", host })).toBe(true);
  });

  it("không có cả Sec-Fetch-Site lẫn Origin (curl, cron) → cho qua", () => {
    expect(check({ host: "app.example.com" })).toBe(true);
  });

  it.each<[string, Record<string, string>, boolean]>([
    ["Origin trùng Host", { origin: "https://app.example.com", host: "app.example.com" }, true],
    ["không phân biệt hoa thường", { origin: "https://app.example.com", host: "APP.Example.com" }, true],
    ["Origin khác Host", { origin: "https://evil.example", host: "app.example.com" }, false],
    ["subdomain khác", { origin: "https://x.app.example.com", host: "app.example.com" }, false],
    ["host giả nối đuôi", { origin: "https://app.example.com.evil.example", host: "app.example.com" }, false],
    ["khác cổng", { origin: "https://app.example.com:8443", host: "app.example.com" }, false],
    ["Origin http khi proxy báo https", { origin: "http://app.example.com", host: "app.example.com", "x-forwarded-proto": "https" }, false],
    ["Origin http khi proxy báo nhiều proto", { origin: "http://app.example.com", host: "app.example.com", "x-forwarded-proto": "HTTPS, http" }, false],
    ["Origin https khi proxy báo https", { origin: "https://app.example.com", host: "app.example.com", "x-forwarded-proto": "https" }, true],
    ["Origin https nhưng proto là http (proxy không báo)", { origin: "https://app.example.com", host: "app.example.com", "x-forwarded-proto": "http" }, true],
    ["mạng nội bộ chạy http", { origin: "http://192.168.1.5:3000", host: "192.168.1.5:3000", "x-forwarded-proto": "http" }, true],
    ["Origin: null", { origin: "null", host: "app.example.com" }, false],
    ["Origin không phải URL", { origin: "app.example.com", host: "app.example.com" }, false],
    ["không có Host để so", { origin: "https://app.example.com" }, false],
    ["khớp X-Forwarded-Host", { origin: "https://app.example.com", host: "10.0.0.5:3000", "x-forwarded-host": "app.example.com" }, true],
    ["X-Forwarded-Host nhiều giá trị", { origin: "https://app.example.com", host: "10.0.0.5", "x-forwarded-host": "proxy.local, App.example.com" }, true],
    ["X-Forwarded-Host khác, Host khớp", { origin: "https://app.example.com", host: "app.example.com", "x-forwarded-host": "proxy.local" }, true],
    ["không khớp cả hai", { origin: "https://evil.example", host: "10.0.0.5", "x-forwarded-host": "app.example.com" }, false],
  ])("%s", (_name, headers, expected) => {
    expect(check(headers)).toBe(expected);
  });
});

describe("readJsonBody / guardMutationRequest", () => {
  const post = (body?: BodyInit, headers: Record<string, string> = {}) =>
    new Request("https://app.example.com/api/x", { method: "POST", body, headers });

  /** Body gửi theo luồng, không có Content-Length; đếm số khối đã bị đọc. */
  function streamed(chunk: string, count: number) {
    const state = { pulled: 0, cancelled: false };
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          if (state.pulled === count) return controller.close();
          state.pulled += 1;
          controller.enqueue(new TextEncoder().encode(chunk));
        },
        cancel() {
          state.cancelled = true;
        },
      },
      { highWaterMark: 0 },
    );
    const request = new Request("https://app.example.com/api/x", {
      method: "POST", body: stream, duplex: "half",
    } as RequestInit);
    return { request, state };
  }

  it("đúng bằng giới hạn thì nhận, hơn 1 byte thì 413", async () => {
    const body = JSON.stringify({ a: "xyz" });
    await expect(readJsonBody(post(body), body.length)).resolves.toEqual({ a: "xyz" });
    await expect(readJsonBody(post(body), body.length - 1)).rejects.toMatchObject({ status: 413 });
  });

  it("đếm theo byte UTF-8, không theo số ký tự", async () => {
    const body = JSON.stringify("ệệệ"); // 5 ký tự, 11 byte
    await expect(readJsonBody(post(body), 10)).rejects.toMatchObject({ status: 413 });
    await expect(readJsonBody(post(body), 11)).resolves.toBe("ệệệ");
  });

  it("Content-Length khai quá lớn → từ chối trước khi đọc body", async () => {
    const request = post("{}", { "content-length": "999" });
    await expect(readJsonBody(request, 100)).rejects.toMatchObject({ status: 413 });
    expect(request.bodyUsed).toBe(false);
  });

  it("Content-Length khai gian nhỏ hoặc sai định dạng → vẫn chặn theo số byte thật", async () => {
    for (const length of ["1", "abc"]) {
      const request = post("x".repeat(200), { "content-length": length });
      await expect(readJsonBody(request, 100)).rejects.toMatchObject({ status: 413 });
    }
  });

  it("body theo luồng vượt giới hạn → dừng ngay, không đọc hết", async () => {
    const { request, state } = streamed("x".repeat(40), 1000);
    await expect(readJsonBody(request, 100)).rejects.toMatchObject({ status: 413 });
    expect(state).toEqual({ pulled: 3, cancelled: true });
  });

  it("ghép đúng JSON bị cắt thành nhiều khối", async () => {
    const { request } = streamed("1", 5);
    await expect(readJsonBody(request, 100)).resolves.toBe(11111);
  });

  it.each([["không có body", undefined], ["rỗng", ""], ["không phải JSON", "{a:"]])(
    "%s → null",
    async (_name, body) => {
      await expect(readJsonBody(post(body), 100)).resolves.toBeNull();
    },
  );

  it("guardMutationRequest: khác nguồn 403, quá lớn 413 (mặc định 64 KB), hợp lệ trả body", async () => {
    const denied = await guardMutationRequest(post("{}", { "sec-fetch-site": "cross-site" }));
    expect("response" in denied && denied.response.status).toBe(403);
    const json = (bytes: number) => JSON.stringify("x".repeat(bytes - 2));
    const tooLarge = await guardMutationRequest(post(json(64 * 1024 + 1)));
    expect("response" in tooLarge && tooLarge.response.status).toBe(413);
    expect(await guardMutationRequest(post(json(64 * 1024)))).toHaveProperty("body");
    expect(await guardMutationRequest(post('{"a":1}'))).toEqual({ body: { a: 1 } });
    expect(await guardMutationRequest(post('{"a":1}'), { readBody: false })).toEqual({ body: null });
  });
});
