import { expect, test } from "@playwright/test";
import { db, closeDb, fixtures } from "./support/db";
import { login, loginAs, logout } from "./support/ui";

test.describe("Đăng nhập / đăng xuất / phân quyền", () => {
  test.afterAll(closeDb);

  test("chưa đăng nhập thì bị chuyển về trang đăng nhập", async ({ page }) => {
    await page.goto("/leave");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("button", { name: "Đăng nhập hệ thống" })).toBeVisible();
  });

  test("sai mật khẩu: báo lỗi rõ ràng, ở lại trang đăng nhập", async ({ page }) => {
    await login(page, fixtures().users.staff, "mat-khau-sai-123");
    await expect(page.getByText("Tên đăng nhập hoặc mật khẩu không chính xác")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("mất mạng lúc bấm đăng nhập: báo trong form, giữ tên đăng nhập, bấm lại là vào được", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "Hàm login() tự bắt yêu cầu đăng nhập trên WebKit nên không giả mất mạng được");
    const { staff } = fixtures().users;
    await page.route("**/login", (route) =>
      route.request().method() === "POST" ? route.abort("connectionfailed") : route.continue(),
    );
    await login(page, staff, "mat-khau-sai-123");
    await expect(page.getByText("Không kết nối được máy chủ")).toBeVisible();
    await expect(page.locator("#identifier")).not.toHaveValue("");

    await page.unroute("**/login");
    await page.getByRole("button", { name: "Đăng nhập hệ thống" }).click();
    await expect(page.getByText("Tên đăng nhập hoặc mật khẩu không chính xác")).toBeVisible();
  });

  test("app còn giữ bản cũ sau khi deploy: tự tải lại trang", async ({ page }) => {
    await page.route("**/login", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({
            status: 404,
            contentType: "text/plain",
            headers: { "x-nextjs-action-not-found": "1" },
            body: "Server action not found.",
          })
        : route.continue(),
    );
    await page.goto("/login");
    await page.locator("#identifier").fill("ai-do");
    await page.locator("#password").fill("mat-khau-sai-123");
    const reloaded = page.waitForEvent("load");
    await page.getByRole("button", { name: "Đăng nhập hệ thống" }).click();
    await reloaded;
    await expect(page.getByRole("button", { name: "Đăng nhập hệ thống" })).toBeVisible();
  });

  test("đăng nhập đúng vào trang tổng quan, đăng xuất xoá phiên", async ({ page, isMobile }) => {
    const { staff } = fixtures().users;
    await loginAs(page, staff);
    await expect(page).toHaveURL(/\/$/);
    // Điện thoại chỉ hiện ảnh đại diện trên đầu trang.
    if (!isMobile) await expect(page.getByText(staff.fullName).first()).toBeVisible();

    await logout(page);
    await page.goto("/leave");
    await expect(page).toHaveURL(/\/login/);
  });

  test("đăng xuất gỡ push của đúng thiết bị này, giữ thiết bị khác", async ({ page }) => {
    const { staff, lead } = fixtures().users;
    const base = `https://fcm.googleapis.com/fcm/send/e2e-${staff.id}`;
    const thisDevice = `${base}-may-nay`;
    const otherDevice = `${base}-dien-thoai`;
    const leadDevice = `${base}-cua-nguoi-khac`;
    // Test chạy lần lượt trên iPhone rồi Android, cùng một DB.
    await db().query("DELETE FROM push_subscriptions WHERE endpoint LIKE $1", [`${base}%`]);
    for (const [userId, endpoint] of [
      [staff.id, thisDevice],
      [staff.id, otherDevice],
      [lead.id, leadDevice],
    ]) {
      await db().query(
        "INSERT INTO push_subscriptions (user_id, endpoint, subscription) VALUES ($1, $2, $3::jsonb)",
        [userId, endpoint, JSON.stringify({ endpoint, keys: { p256dh: "x", auth: "x" } })],
      );
    }
    const remaining = async () =>
      (
        await db().query<{ endpoint: string }>(
          "SELECT endpoint FROM push_subscriptions WHERE endpoint LIKE $1 ORDER BY endpoint",
          [`${base}%`],
        )
      ).rows.map((row) => row.endpoint);

    // Trình duyệt test không đăng ký push thật được: giả lập đăng ký sẵn có của máy.
    let currentEndpoint = thisDevice;
    await page.exposeFunction("e2ePushEndpoint", () => currentEndpoint);
    await page.addInitScript(() => {
      const w = window as unknown as { e2ePushEndpoint: () => Promise<string> };
      navigator.serviceWorker.getRegistration = async () =>
        ({
          pushManager: { getSubscription: async () => ({ endpoint: await w.e2ePushEndpoint() }) },
        }) as unknown as ServiceWorkerRegistration;
    });

    await loginAs(page, staff);
    await logout(page);
    expect(await remaining()).toEqual([leadDevice, otherDevice].sort());

    // Gửi endpoint của người khác lên cũng không xoá được.
    currentEndpoint = leadDevice;
    await loginAs(page, staff);
    await logout(page);
    expect(await remaining()).toEqual([leadDevice, otherDevice].sort());
  });

  test("nhân viên thường không vào được trang quản trị nhân sự", async ({ page }) => {
    await loginAs(page, fixtures().users.staff);
    await page.goto("/admin/hr");
    await expect(page).toHaveURL(/\/$/);
  });
});
