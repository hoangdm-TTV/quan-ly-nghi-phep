import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/updates/route";
import { hasApprovalQueue } from "@/lib/auth/roles";
import { getApprovalCounts } from "@/lib/dashboard/approval-counts";
import type { Updates } from "@/lib/dashboard/updates";
import { pool } from "@/lib/db/pool";
import { getSafeUserById } from "@/lib/db/queries/users";
import { USER_KEYS, actAs, createWorld, ids, newLeave, newOutOffice, type UserKey } from "./support/world";

const request = (seen = "") => GET(new NextRequest(`http://localhost/api/updates?seen=${encodeURIComponent(seen)}`));

async function ask(actor: UserKey, seen?: string): Promise<Updates> {
  actAs(actor);
  const response = await request(seen);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  return response.json();
}

async function notifyUser(user: UserKey, title: string, minutesAgo = 0, read = false) {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO notifications (user_id, title, body, created_at, read_at)
     VALUES ($1, $2, 'Nội dung', NOW() - $3 * INTERVAL '1 minute', CASE WHEN $4 THEN NOW() END) RETURNING id`,
    [ids[user], title, minutesAgo, read],
  );
  return rows[0].id;
}

beforeAll(createWorld);
beforeEach(() => pool.query("TRUNCATE leave_requests, out_office_requests, notifications CASCADE"));
afterAll(() => pool.end());

it("chưa đăng nhập → 401", async () => {
  actAs(null);
  expect((await request()).status).toBe(401);
});

describe("số đơn chờ", () => {
  it.each(USER_KEYS)("%s: trùng với số đếm của layout ở mọi hàng đợi", async (key) => {
    const departed = { status: "APPROVED", actual_departure_at: new Date() };
    for (const owner of USER_KEYS) {
      await newLeave(owner);
      await newLeave(owner, { status: "APPROVED_BY_LEAD", requires_director_approval: true });
      await newOutOffice(owner);
      await newOutOffice(owner, { status: "APPROVED" });
      await newOutOffice(owner, departed);
    }
    const user = (await getSafeUserById(ids[key]))!;
    const { approvalCounts, requestsVersion } = await ask(key);
    expect(approvalCounts).toEqual(await getApprovalCounts(user));
    const total = Object.values(approvalCounts).reduce((sum, count) => sum + count, 0);
    expect(total > 0).toBe(hasApprovalQueue(user));
    expect(requestsVersion !== null).toBe(hasApprovalQueue(user));
  });

  it("một đơn vào, một đơn ra cùng lúc: số không đổi nhưng requestsVersion đổi", async () => {
    const first = await newLeave("staffA");
    const before = await ask("managerA");
    expect((await ask("managerA")).requestsVersion).toBe(before.requestsVersion);

    await pool.query("UPDATE leave_requests SET status = 'COMPLETED' WHERE id = $1", [first]);
    await newLeave("peerA");
    const after = await ask("managerA");
    expect(after.approvalCounts).toEqual(before.approvalCounts);
    expect(after.requestsVersion).not.toBe(before.requestsVersion);
  });
});

describe("thông báo", () => {
  it("chỉ gửi danh sách khi khác bản client đang giữ: có tin mới, đã đọc, bị xoá", async () => {
    const old = await notifyUser("staffA", "Tin cũ", 60, true);
    await notifyUser("staffB", "Tin của người khác");
    const first = (await ask("staffA")).notifications!;
    expect(first).toMatchObject({ unread: 0, items: [{ id: old, title: "Tin cũ" }] });
    expect((await ask("staffA", first.version)).notifications).toBeUndefined();

    const fresh = await notifyUser("staffA", "Tin mới");
    const second = (await ask("staffA", first.version)).notifications!;
    expect(second.unread).toBe(1);
    expect(second.items.map((item) => item.id)).toEqual([fresh, old]);

    await pool.query("UPDATE notifications SET read_at = NOW() WHERE id = $1", [fresh]);
    const third = (await ask("staffA", second.version)).notifications!;
    expect(third.unread).toBe(0);

    await pool.query("DELETE FROM notifications WHERE id = $1", [old]);
    const fourth = (await ask("staffA", third.version)).notifications!;
    expect(fourth.items.map((item) => item.id)).toEqual([fresh]);
    expect((await ask("staffA", fourth.version)).notifications).toBeUndefined();
  });

  it("hiện 30 tin mới nhất nhưng đếm mọi tin chưa đọc; tin tạo cùng lúc không làm phiên bản đổi", async () => {
    await pool.query(
      "INSERT INTO notifications (user_id, title, body) SELECT $1, 'Tin ' || n, 'Nội dung' FROM generate_series(1, 45) n",
      [ids.staffA],
    );
    const { unread, items, version } = (await ask("staffA")).notifications!;
    expect(unread).toBe(45);
    expect(items).toHaveLength(30);
    expect((await ask("staffA", version)).notifications).toBeUndefined();

    // Đọc một tin nằm ngoài 30 tin đang hiện: danh sách giữ nguyên nhưng số chưa đọc phải đổi.
    await pool.query("UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND id <> ALL($2::uuid[])", [
      ids.staffA,
      items.map((item) => item.id),
    ]);
    expect((await ask("staffA", version)).notifications?.unread).toBe(30);
  });

  it("chưa có tin nào", async () => {
    const { notifications } = await ask("staffA");
    expect(notifications).toMatchObject({ unread: 0, items: [] });
    expect((await ask("staffA", notifications!.version)).notifications).toBeUndefined();
  });
});

it.each<UserKey>(["staffA", "admin"])("%s: mỗi lượt hỏi 2 truy vấn (phiên + số liệu), thêm 1 khi có tin mới", async (key) => {
  await notifyUser(key, "Tin");
  const spy = vi.spyOn(pool, "query");
  const { notifications } = await ask(key);
  expect(spy).toHaveBeenCalledTimes(3);
  spy.mockClear();
  await ask(key, notifications!.version);
  expect(spy).toHaveBeenCalledTimes(2);
  spy.mockRestore();
});
