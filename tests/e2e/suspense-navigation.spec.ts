import { expect, test, type Page } from "@playwright/test";
import { closeDb, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

/**
 * Trang chủ có <Suspense>: mọi chuyển trang mềm phải hoàn tất.
 * Không có bản vá scripts/patch-react-suspense-loader.cjs thì các bước này treo.
 */
test.afterAll(closeDb);

type NextWindow = { next: { router: { push(url: string): void; refresh(): void } } };
const push = (page: Page, url: string) =>
  page.evaluate((to) => (window as unknown as NextWindow).next.router.push(to), url);

test("đổi tham số cùng trang nhiều lần, ngay sau khi tải, không bị treo", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  for (let round = 0; round < 6; round++) {
    await page.goto(round % 2 ? "/admin/ai-monitor" : "/");
    await page.waitForTimeout(round * 150);
    const path = new URL(page.url()).pathname;
    for (let i = 0; i < 5; i++) {
      await push(page, `${path}?z=${round}-${i}`);
      await expect(page).toHaveURL(new RegExp(`z=${round}-${i}$`), { timeout: 4_000 });
    }
  }
});

test("bấm Back liên tiếp thật nhanh: form lọc về đúng giá trị đầu", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  const view = page.locator('[name="view"]');
  for (let round = 0; round < 6; round++) {
    await page.goto("/");
    const initial = await view.inputValue();
    await view.selectOption("week");
    await expect(page).toHaveURL(/view=week/);
    const week = page.url();
    await page.getByRole("button", { name: "Tuần trước" }).click();
    await expect(page).not.toHaveURL(week);
    await view.selectOption("year");
    await expect(page).toHaveURL(/view=year/);
    for (let i = 0; i < 3; i++) await page.goBack();
    await expect(view).toHaveValue(initial, { timeout: 4_000 });
  }
});

test("chuyển trang khi server action đang chạy: tới đúng trang và ở lại đó", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.goto("/admin/hr?section=organization");
  await page.waitForTimeout(500);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/admin/hr?section=organization", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });
  const form = page.locator("form").filter({ has: page.getByPlaceholder("Tên phòng ban") });
  await form.getByPlaceholder("Tên phòng ban").fill("[E2E] Đang gửi");
  await form.getByRole("button", { name: "Thêm", exact: true }).click();
  await push(page, "/holidays");
  await page.waitForTimeout(500);
  release(); // React giữ việc chuyển trang tới khi action xong
  await expect(page).toHaveURL(/\/holidays$/);
  await page.waitForTimeout(1_500);
  await expect(page).toHaveURL(/\/holidays$/);
  await push(page, "/employees");
  await expect(page).toHaveURL(/\/employees$/);
});

test("trang chủ gửi khung trước, báo cáo nằm trong khối stream riêng", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  const html = await (await page.request.get("/")).text();
  expect(html).toContain("Đang tải báo cáo");
  // Đơn cá nhân có mặt ngay trong khung, trước dữ liệu báo cáo.
  expect(html.indexOf("Đơn của tôi")).toBeGreaterThan(-1);
  await page.goto("/");
  await expect(page.getByRole("form", { name: /Lọc kỳ/ })).toBeVisible();
  await expect(page.getByText("Đang tải báo cáo…")).toHaveCount(0);
});
