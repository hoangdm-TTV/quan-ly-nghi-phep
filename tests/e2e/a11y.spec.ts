import { expect, test, type Page } from "@playwright/test";
import { closeDb, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

/** Dùng bàn phím: giữ focus trong hộp thoại, Escape / bấm ra ngoài đóng menu, sidebar ẩn trên mobile. */
test.afterAll(closeDb);

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
const focusInDialog = (page: Page) =>
  page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));

test("hộp thoại giữ focus khi Tab và trả focus về nút đã mở", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.goto("/holidays");
  const opener = button(page, "Thêm ngày lễ");
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const count = await dialog.locator("button, input, select, textarea, a[href]").count();
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < count + 2; i++) {
      await page.keyboard.press(key);
      expect(await focusInDialog(page), `${key} lần ${i + 1} ra ngoài hộp thoại`).toBe(true);
    }
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("hộp xác nhận: focus sẵn nút đồng ý, huỷ thì trả focus và không gửi form", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.goto("/admin/hr?section=organization");
  const row = page.locator("details").filter({ hasText: "[E2E] Phòng kiểm thử" }).first();
  await row.locator("summary").click();
  const opener = row.getByRole("button", { name: "Xóa nếu chưa được sử dụng" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: /Xóa phòng ban/ });
  await expect(dialog.getByRole("button", { name: "Xóa phòng ban" })).toBeFocused();
  await dialog.getByRole("button", { name: "Huỷ" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await expect(row).toBeVisible();
});

test("chuông thông báo đóng bằng Escape và khi bấm ra ngoài", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  const bell = button(page, "Thông báo");
  const panel = page.getByText(/Bạn đã xem hết thông báo|thông báo chưa đọc/);

  await bell.click();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();

  await bell.click();
  await panel.click(); // bấm bên trong thì không đóng
  await expect(panel).toBeVisible();
  await page.mouse.click(700, 850);
  await expect(panel).toHaveCount(0);

  await bell.click();
  await bell.click();
  await expect(panel).toHaveCount(0);
});

test("máy tính: sidebar không bị inert", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  await expect(page.locator("aside")).toBeVisible();
  await expect(page.locator("aside")).not.toHaveAttribute("inert");
});

test.describe("điện thoại", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("menu hồ sơ đóng bằng Escape và khi bấm ra ngoài", async ({ page }) => {
    await loginAs(page, fixtures().users.staff);
    const trigger = button(page, "Mở menu tài khoản");
    const item = page.getByRole("link", { name: "Hồ sơ tài khoản" }).filter({ visible: true });

    await trigger.click();
    await expect(item).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(item).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(item).toBeVisible();
    await page.mouse.click(20, 600);
    await expect(item).toHaveCount(0);
  });

  test("sidebar: inert khi đóng, Escape đóng và trả focus về nút menu", async ({ page }) => {
    await loginAs(page, fixtures().users.staff);
    const aside = page.locator("aside");
    const trigger = button(page, "Mở menu");
    await expect(aside).toHaveAttribute("inert");
    await expect(aside).toBeHidden();

    await trigger.click();
    await expect(aside).toBeVisible();
    await expect(aside).not.toHaveAttribute("inert");
    await expect(page.getByRole("button", { name: "Đóng menu" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(aside).toHaveAttribute("inert");
    await expect(aside).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
