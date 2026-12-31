import { expect, test, type Page } from "@playwright/test";
import { closeDb, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

/** Menu phản hồi ngay khi bấm, không vòng xoay; rê chuột là tải trước cả trang. */
test.afterAll(closeDb);

/** Giữ dữ liệu của trang đích lại cho tới khi gọi hàm trả về. */
async function holdPage(page: Page, path: string) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${path}?*_rsc=*`, async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

test("máy tính: bấm menu là tô sáng ngay dù trang chưa về, không có vòng xoay", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.waitForLoadState("networkidle");
  const release = await holdPage(page, "/employees");
  const link = page.locator('aside a[href="/employees"]');
  await link.click();
  await expect(link).toHaveClass(/bg-brand/);
  await expect(page).not.toHaveURL(/\/employees$/);
  await expect(page.locator("aside .animate-spin")).toHaveCount(0);
  release();
  await expect(page).toHaveURL(/\/employees$/);
  await expect(link).toHaveClass(/bg-brand/);
  // Nút Back: mục đang sáng phải theo trang thật, không kẹt ở mục vừa bấm.
  await page.goBack();
  await expect(link).not.toHaveClass(/bg-brand/);
});

test("máy tính: rê chuột tải sẵn trang, bấm thì mở mà không phải gọi thêm máy chủ", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.waitForLoadState("networkidle");
  const times: string[] = [];
  // Menu Admin dài nên các nhóm này thu gọn, rời đi cũng tự đóng: mở ngay trước khi bấm.
  const groupOf: Record<string, string> = { "/holidays": "Quản trị", "/timesheet/company": "Bảng công", "/admin/hr": "Quản trị" };
  for (const path of ["/employees", "/holidays", "/reports", "/timesheet/company", "/admin/hr"]) {
    const link = page.locator(`aside nav a[href="${path}"]`);
    if (groupOf[path]) await page.locator("aside nav").getByRole("button", { name: groupOf[path] }).click();
    const isPage = (url: string) => new URL(url).pathname === path && url.includes("_rsc=");
    const loaded = page.waitForResponse((response) => isPage(response.url()));
    const hoverAt = Date.now();
    await link.hover();
    await (await loaded).finished();
    const loadMs = Date.now() - hoverAt;
    let requests = 0;
    const count = (request: { url(): string }) => void (isPage(request.url()) && requests++);
    page.on("request", count);
    const clickMs = await link.evaluate(async (element, expected) => {
      const start = performance.now();
      (element as HTMLElement).click();
      while (location.pathname !== expected) await new Promise((resolve) => setTimeout(resolve, 1));
      return Math.round(performance.now() - start);
    }, path);
    page.off("request", count);
    expect(requests, path).toBe(0);
    times.push(`${path}: tải trước ${loadMs}ms, bấm ${clickMs}ms`);
  }
  expect(times.length).toBe(5);
  console.log(times.join("\n"));
});

test("điện thoại: bấm là đóng menu và popup ngay, thanh dưới tô sáng ngay", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await loginAs(page, fixtures().users.staff);
  await page.waitForLoadState("networkidle");

  let release = await holdPage(page, "/out-office");
  const tab = page.getByRole("navigation", { name: "Điều hướng nhanh" }).locator('a[href="/out-office"]');
  await tab.click();
  await expect(tab).toHaveClass(/text-brand/);
  await expect(page).not.toHaveURL(/\/out-office$/);
  release();
  await expect(page).toHaveURL(/\/out-office$/);

  release = await holdPage(page, "/leave/new");
  await page.getByRole("button", { name: "Tạo đơn mới" }).click();
  await page.getByRole("link", { name: "Đơn nghỉ phép", exact: true }).click();
  await expect(page.getByText("Tạo đơn nhanh")).toHaveCount(0);
  release();
  await expect(page).toHaveURL(/\/leave\/new$/);
});
