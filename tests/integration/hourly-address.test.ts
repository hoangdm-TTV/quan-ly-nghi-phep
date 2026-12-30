/** Tra tên đường theo tọa độ: quyền gọi, nội dung gửi ra ngoài, nhớ kết quả, lỗi dịch vụ. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/hourly-checks/address/route";
import { pool } from "@/lib/db/pool";
import { actAs, createWorld, ids, type UserKey } from "./support/world";

const get = (key: UserKey, query: string) => {
  actAs(key);
  return GET(new Request(`http://localhost/api/hourly-checks/address?${query}`));
};
const answer = (body: unknown, status = 200) => vi.fn(async (_url: string) => Response.json(body, { status }));

beforeAll(async () => {
  await createWorld();
  await pool.query("TRUNCATE hourly_check_members");
  await pool.query(
    "INSERT INTO hourly_check_members (user_id, starts_on, required_hours, auto_deduct) VALUES ($1, '2026-01-01', '{8}', TRUE)",
    [ids.staffA],
  );
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => pool.end());

describe("tra địa chỉ", () => {
  it("chỉ gửi tọa độ đã làm tròn, chỗ đã tra thì không gọi lại", async () => {
    const fetchMock = answer({ address: { road: "Phố A", suburb: "Phường B", city: "Hà Nội" } });
    vi.stubGlobal("fetch", fetchMock);
    const first = await get("staffA", "lat=21.028511&lon=105.854167");
    expect(await first.json()).toEqual({ address: "Phố A, Phường B, Hà Nội" });
    await get("staffA", "lat=21.028513&lon=105.854169");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const params = new URL(fetchMock.mock.calls[0][0]).searchParams;
    expect([params.get("lat"), params.get("lon")]).toEqual(["21.0285", "105.8542"]);
  });

  it("dịch vụ lỗi thì không có địa chỉ, lần sau tra lại", async () => {
    vi.stubGlobal("fetch", answer({}, 503));
    expect(await (await get("staffA", "lat=10&lon=106")).json()).toEqual({ address: null });
    vi.stubGlobal("fetch", answer({ address: { road: "Đường C" } }));
    expect(await (await get("staffA", "lat=10&lon=106")).json()).toEqual({ address: "Đường C" });
  });

  it("từ chối người không phải chấm theo giờ và tọa độ sai", async () => {
    const fetchMock = answer({});
    vi.stubGlobal("fetch", fetchMock);
    expect((await get("staffB", "lat=21&lon=105")).status).toBe(403);
    expect((await get("staffA", "lat=999&lon=105")).status).toBe(400);
    expect((await get("staffA", "lon=105")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
