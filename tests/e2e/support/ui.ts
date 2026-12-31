import { expect, type Page } from "@playwright/test";
import { fixtures, type E2eUser } from "./db";

/** dd/mm/yyyy như người dùng gõ vào ô ngày. */
export function toVNDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

/**
 * WebKit không nhận cookie `Secure` qua http://localhost (Chrome thì có ngoại lệ), nên tự
 * đặt cookie phiên không có cờ này. Chỉ trong E2E; web thật chạy HTTPS.
 */
async function acceptSessionCookieOnWebKit(page: Page) {
  if (page.context().browser()?.browserType().name() !== "webkit") return;
  await page.route(/\/login(\?|$)/, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch({ maxRedirects: 0 });
    for (const { name, value } of response.headersArray()) {
      if (name.toLowerCase() !== "set-cookie") continue;
      const pair = value.split(";")[0];
      const cookieName = pair.slice(0, pair.indexOf("="));
      const cookieValue = pair.slice(pair.indexOf("=") + 1);
      if (cookieValue) {
        await page.context().addCookies([{ name: cookieName, value: cookieValue, url: page.url(), httpOnly: true, secure: false }]);
      }
    }
    // WebKit không cho trả mã 303; Next chuyển trang theo header x-action-redirect nên 200 là đủ.
    const headers = response.headers();
    delete headers["set-cookie"];
    await route.fulfill({ response, status: 200, headers });
  });
}

export async function login(page: Page, user: E2eUser, password = fixtures().password) {
  await acceptSessionCookieOnWebKit(page);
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
  // Header có 2 nút (máy tính / menu tài khoản trên điện thoại): mở menu nếu có, rồi bấm nút đang hiển thị.
  const accountMenu = page.locator('[aria-label="Mở menu tài khoản"]').filter({ visible: true });
  if (await accountMenu.count()) await accountMenu.click();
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
