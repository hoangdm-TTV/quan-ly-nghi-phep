import { expect, test } from "@playwright/test";
import { fixtures } from "./support/db";
import { loginAs } from "./support/ui";

test("Admin đổi giờ và tắt tự nhắc đơn, tải lại vẫn còn", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.goto("/admin/reminders");
  const enabled = page.getByLabel("Tự nhắc đơn chờ quá 24 giờ mỗi ngày");
  const hour = page.getByLabel("Giờ nhắc");
  const save = page.getByRole("button", { name: "Lưu cài đặt" });

  await enabled.check();
  await hour.selectOption("10");
  await save.click();
  await expect(page.getByText("Đã lưu: tự nhắc mỗi ngày từ 10 giờ.")).toBeVisible();
  await page.reload();
  await expect(enabled).toBeChecked();
  await expect(hour).toHaveValue("10");

  await enabled.uncheck();
  await save.click();
  await expect(page.getByText("Đã tắt tự nhắc đơn.")).toBeVisible();
  await page.reload();
  await expect(enabled).not.toBeChecked();
  await expect(page.getByText("Sửa lần cuối lúc")).toBeVisible();
});

test("người không phải Admin không vào được trang nhắc đơn", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  await page.goto("/admin/reminders");
  await expect(page).toHaveURL(/\/$/);
});
