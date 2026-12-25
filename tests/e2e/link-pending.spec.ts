import { expect, test, type Page } from "@playwright/test";
import { closeDb, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

/** Trang đích mở chậm thì menu phải báo đang tải; mở nhanh thì không nháy. */
test.afterAll(closeDb);
const opening = (page: Page) => page.getByText("Đang mở trang…");

/** Giữ dữ liệu của trang đích lại cho tới khi gọi hàm trả về. */
async function holdPage(page: Page, path: string) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${path}?*_rsc=*`, async (route) => {
    if (!route.request().headers()["next-router-prefetch"]) await held;
    await route.continue();
  });
  return release;
}

test("máy tính: menu trái báo đang mở trang rồi tự hết", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.waitForLoadState("networkidle");
  const release = await holdPage(page, "/employees");
  const link = page.locator('aside a[href="/employees"]');
  await link.click();
  await expect(opening(page)).toBeAttached();
  await expect(link.locator(".animate-spin")).toBeVisible();
  release();
  await expect(page).toHaveURL(/\/employees$/);
  await expect(opening(page)).toHaveCount(0);
  await expect(link.locator(".animate-spin")).toHaveCount(0);
});

test("điện thoại: menu trái đã đóng vẫn thấy vạch; popup tạo đơn chờ trang mở mới đóng", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await loginAs(page, fixtures().users.staff);
  await page.waitForLoadState("networkidle");

  let release = await holdPage(page, "/profile");
  await page.getByRole("button", { name: "Mở menu", exact: true }).click();
  await page.locator('aside a[href="/profile"]').first().click();
  const bar = page.locator("body > [role=status]");
  await expect(bar).toBeVisible();
  expect(await bar.boundingBox()).toMatchObject({ x: 0, y: 0, width: 375 });
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/bar.png` });
  release();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(bar).toHaveCount(0);

  release = await holdPage(page, "/leave/new");
  await page.getByRole("button", { name: "Tạo đơn mới" }).click();
  const quick = page.getByRole("link", { name: "Đơn nghỉ phép", exact: true });
  await quick.click();
  await expect(quick.locator(".animate-spin")).toBeVisible();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/quick.png` });
  release();
  await expect(page).toHaveURL(/\/leave\/new$/);
  await expect(page.getByText("Tạo đơn nhanh")).toHaveCount(0);
});
