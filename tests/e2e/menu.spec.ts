import path from "node:path";
import { expect, test } from "@playwright/test";
import { fixtures } from "./support/db";
import { loginAs } from "./support/ui";

const shot = (name: string) => (process.env.E2E_SHOTS ? path.join(process.env.E2E_SHOTS, `${name}.png`) : undefined);

test("Admin trên laptop: menu thu gọn vừa một màn hình, nhóm đang dùng tự mở, tự đóng mở được", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await loginAs(page, fixtures().users.admin);
  const nav = page.getByRole("navigation", { name: "Menu chính" });
  await expect(nav.getByRole("link", { name: "Duyệt đơn nghỉ phép" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Quản trị nhân sự" })).toHaveCount(0);
  expect(await nav.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(0);
  if (shot("")) await page.screenshot({ path: shot("menu-admin") });

  const group = nav.getByRole("button", { name: "Quản trị" });
  await group.click();
  // Nhóm ở cuối menu: mở ra thì thấy ngay cả mục cuối, không phải tự cuộn.
  await expect(nav.getByRole("link", { name: "Giám sát trợ lý AI" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  if (shot("")) await page.screenshot({ path: shot("menu-admin-open") });
  await nav.getByRole("link", { name: "Quản lý ngày lễ" }).click();
  await expect(page).toHaveURL(/\/holidays$/);
  await expect(nav.locator('a[aria-current="page"]')).toHaveText("Quản lý ngày lễ");
  await group.click();
  await expect(group).toHaveAttribute("aria-expanded", "false");
  // Chuyển sang nhóm khác thì nhóm vừa rời tự đóng, không để menu dài dần ra.
  await group.click();
  await nav.getByRole("link", { name: "Quản trị nhân sự" }).click();
  await expect(page).toHaveURL(/\/admin\/hr/);
  await expect(group).toHaveAttribute("aria-expanded", "true");
  await nav.getByRole("link", { name: "Duyệt đơn nghỉ phép" }).click();
  await expect(nav.locator('a[aria-current="page"]')).toHaveText(/Duyệt đơn nghỉ phép/);
  await expect(group).toHaveAttribute("aria-expanded", "false");
  // Mở thẳng một trang trong nhóm thì nhóm đó mở sẵn.
  await page.goto("/timesheet/import");
  await expect(nav.getByRole("link", { name: "Quản lý bảng công" })).toBeInViewport({ ratio: 1 });
  if (shot("")) await page.screenshot({ path: shot("menu-admin-group") });
});

test.describe("màn hình cảm ứng", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  for (const role of ["staff", "manager", "admin"] as const) {
    test(`điện thoại (${role}): menu đủ mục, nút đủ to để chạm, có lối vào hồ sơ`, async ({ page }) => {
      await loginAs(page, fixtures().users[role]);
      await page.getByRole("button", { name: "Mở menu", exact: true }).click();
      const nav = page.getByRole("navigation", { name: "Menu chính" });
      await expect(nav.getByText("Đơn từ")).toBeVisible();
      await page.waitForTimeout(300);
      if (shot("")) await page.screenshot({ path: shot(`menu-mobile-${role}`) });
      if (role === "staff") await expect(nav.getByRole("button")).toHaveCount(0);
      if (role === "manager") await expect(nav.getByRole("link", { name: "Đơn phòng ban" })).toHaveCount(2);
      const heights = await nav.locator("a, button").evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().height));
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(40);
      await page.locator("aside").getByRole("link", { name: "Hồ sơ tài khoản" }).click();
      await expect(page).toHaveURL(/\/profile$/);
    });
  }
});
