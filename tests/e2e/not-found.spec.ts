import { expect, test } from "@playwright/test";
import { closeDb, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

test.afterAll(closeDb);
const MISSING_ID = "00000000-0000-4000-8000-000000000000";

test("404 tiếng Việt, có đường về trang chủ", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);

  // Trong dashboard: giữ menu/header.
  for (const path of [`/leave/${MISSING_ID}`, "/out-office/khong-phai-uuid"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Không tìm thấy nội dung" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Đăng xuất" }).filter({ visible: true }).first()).toBeVisible();
  }

  // Ngoài dashboard: trang in và đường dẫn không tồn tại.
  for (const path of [`/leave/${MISSING_ID}/form`, "/khong-co-trang-nay"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Không tìm thấy trang" })).toBeVisible();
  }
  await page.getByRole("link", { name: "Về trang chủ" }).click();
  await expect(page).toHaveURL(/\/$/);
});
