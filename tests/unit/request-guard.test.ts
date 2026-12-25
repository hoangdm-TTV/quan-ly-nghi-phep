import { afterEach, describe, expect, it, vi } from "vitest";
import { DEV_TUNNEL_HOST } from "@/lib/http/allowed-origins.mjs";
import { isSameOriginRequest } from "@/lib/http/request-guard";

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
