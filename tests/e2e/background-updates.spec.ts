import { expect, test, type Page } from "@playwright/test";
import { closeDb, db, fixtures } from "./support/db";
import { loginAs, queueCard } from "./support/ui";

/**
 * Lượt hỏi nền của tab đang mở (components/dashboard/use-updates.ts), chạy bằng đồng hồ giả: người duyệt thấy đơn
 * mới trong 15 giây, người khác hỏi thưa dần, và quay lại tab thì hỏi ngay.
 */
const REASON = "E2E hỏi nền";
const MINUTE = 60_000;
const UPDATES = /\/api\/updates\?/;

const clean = async () => {
  await db().query("DELETE FROM leave_requests WHERE reason = $1", [REASON]);
  await db().query("DELETE FROM notifications WHERE title = $1", [REASON]);
};
test.beforeEach(clean);
test.afterEach(clean);
test.afterAll(closeDb);

/** Nhân viên vừa gửi đơn từ máy khác. */
async function newLeave() {
  const { rows } = await db().query<{ id: string }>(
    `INSERT INTO leave_requests (employee_id, start_date, end_date, duration_days, contact_phone, reason, status)
     VALUES ($1, '2031-01-02', '2031-01-02', 1, '0900000000', $2, 'PENDING') RETURNING id`,
    [fixtures().users.staff.id, REASON],
  );
  return rows[0].id;
}

/** Mở trang với đồng hồ đứng yên: chỉ `page.clock` mới làm thời gian trôi. */
async function openWithClock(page: Page, path: string) {
  const start = new Date();
  await page.clock.install({ time: start });
  const answered = page.waitForResponse(UPDATES);
  await page.goto(path);
  await (await answered).finished();
  await page.clock.pauseAt(new Date(start.getTime() + MINUTE / 2));
  await page.waitForLoadState("networkidle");
}

/** Chạy `action`, chờ đúng lượt hỏi mà nó gây ra được trả lời xong. */
async function untilAnswered(page: Page, action: () => Promise<unknown>) {
  const answered = page.waitForResponse(UPDATES);
  await action();
  await (await answered).finished();
}

async function setTabVisible(page: Page, visible: boolean) {
  await page.evaluate((state) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visible ? "visible" : "hidden");
}

test("người duyệt để máy yên 20 phút: đơn mới vẫn hiện trong 15 giây, kể cả khi số đơn không đổi", async ({ page }) => {
  await loginAs(page, fixtures().users.manager);
  await openWithClock(page, "/approvals/leave");
  await untilAnswered(page, () => page.clock.fastForward(20 * MINUTE));

  const first = await newLeave();
  await expect(queueCard(page, `/leave/${first}`)).toHaveCount(0);
  await page.clock.runFor(15_000);
  await expect(queueCard(page, `/leave/${first}`)).toBeVisible();
  const badge = page.locator('a[href^="/approvals/leave"]').filter({ hasText: "1", visible: true });
  await expect(badge.first()).toBeVisible();

  // Một đơn rút, một đơn vào giữa hai lượt hỏi: vẫn là 1 đơn, nhưng danh sách phải là đơn mới.
  await db().query("DELETE FROM leave_requests WHERE id = $1", [first]);
  const second = await newLeave();
  await page.clock.runFor(15_000);
  await expect(queueCard(page, `/leave/${second}`)).toBeVisible();
  await expect(queueCard(page, `/leave/${first}`)).toHaveCount(0);
});

test("nhân viên: không thao tác thì hỏi thưa dần, chạm lại hoặc quay lại tab thì hỏi ngay", async ({ page, hasTouch }) => {
  await loginAs(page, fixtures().users.staff);
  await openWithClock(page, "/profile");
  const requests: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (!pathname.includes(".")) requests.push(pathname); // bỏ tệp tĩnh: logo.png đi kèm mỗi lần tải lại trang
  });
  const interact = () => (hasTouch ? page.touchscreen.tap(200, 300) : page.mouse.move(200, 300));

  // Đã qua 30 giây lúc mở trang; tới phút 10 còn các lượt ở phút 1, 2, 4, 8.
  for (let i = 0; i < 38; i++) {
    await page.clock.runFor(15_000);
    await page.waitForTimeout(20);
  }
  expect(requests).toEqual(Array(4).fill("/api/updates"));

  await untilAnswered(page, async () => {
    await interact();
    await page.clock.runFor(100);
  });
  await untilAnswered(page, () => page.clock.runFor(MINUTE));

  requests.length = 0;
  await setTabVisible(page, false);
  await page.clock.runFor(20 * MINUTE);
  expect(requests).toEqual([]);
  await untilAnswered(page, () => setTabVisible(page, true));
});

test("chuông: tin mới hiện ở lượt hỏi kế tiếp, đã đọc thì lượt sau không hiện lại là chưa đọc", async ({ page }) => {
  const { staff } = fixtures().users;
  await loginAs(page, staff);
  await db().query("DELETE FROM notifications WHERE user_id = $1", [staff.id]);
  await openWithClock(page, "/profile");
  const bell = page.getByRole("button", { name: "Thông báo", exact: true });
  await expect(bell).toHaveText("");

  await db().query("INSERT INTO notifications (user_id, title, body) VALUES ($1, $2, 'Đơn đã được duyệt')", [staff.id, REASON]);
  await untilAnswered(page, () => page.clock.runFor(MINUTE));
  await expect(bell).toHaveText("1");
  await bell.click();
  await expect(page.getByRole("button", { name: REASON })).toBeVisible();
  await page.getByRole("button", { name: "Đọc tất cả" }).click();
  await expect(bell).toHaveText("");

  await untilAnswered(page, () => page.clock.runFor(MINUTE));
  await expect(page.getByText("Bạn đã xem hết thông báo")).toBeVisible();
  await expect(bell).toHaveText("");
});

test("phiên hết hạn khi tab đang mở: về trang đăng nhập", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  await openWithClock(page, "/profile");
  await page.context().clearCookies();
  await page.clock.runFor(MINUTE);
  await expect(page).toHaveURL(/\/login/);
});
