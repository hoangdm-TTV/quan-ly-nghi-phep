import { expect, type Page } from "@playwright/test";
import { fixtures, type E2eUser } from "./db";

/** dd/mm/yyyy như người dùng gõ vào ô ngày. */
export function toVNDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export async function login(page: Page, user: E2eUser, password = fixtures().password) {
  await page.goto("/login");
  await page.locator("#identifier").fill(user.username);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Đăng nhập hệ thống" }).click();
}

export async function loginAs(page: Page, user: E2eUser) {
  await login(page, user);
  await expect(page).not.toHaveURL(/\/login/);
}

export async function logout(page: Page) {
  // Header có 2 nút (máy tính / menu điện thoại): bấm nút đang hiển thị.
  await page.getByRole("button", { name: "Đăng xuất" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/login/);
}

/** Gửi đơn: bấm nút gửi rồi xác nhận trong hộp "Kiểm tra đơn" hiện ra để xem lại. */
export async function submitWithReview(page: Page, submitLabel: string) {
  await page.getByRole("button", { name: submitLabel }).click();
  const review = page.getByRole("dialog", { name: /Kiểm tra đơn/ });
  await expect(review).toBeVisible();
  await review.getByRole("button", { name: "Xác nhận gửi đơn" }).click();
}

/** Thẻ đơn trong hàng đợi duyệt, nhận diện bằng liên kết tới chi tiết đơn. */
export function queueCard(page: Page, href: string) {
  return page
    .locator("div.rounded-2xl")
    .filter({ has: page.locator(`a[href="${href}"]`) })
    .last();
}
