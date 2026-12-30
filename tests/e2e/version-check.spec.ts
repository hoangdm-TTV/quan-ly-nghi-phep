import { expect, test, type Page } from "@playwright/test";

/** Đánh dấu trang đang mở; tải lại thì dấu mất. */
async function openMarked(page: Page) {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    (window as unknown as { cu?: boolean }).cu = true;
  });
}
const isSamePage = (page: Page) => page.evaluate(() => (window as unknown as { cu?: boolean }).cu === true);
const reopenApp = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));
const serveNewVersion = (page: Page) =>
  page.route("**/api/version", (route) => route.fulfill({ json: { version: "ban-moi" } }));

test("mở lại app: cùng bản thì giữ nguyên trang", async ({ page }) => {
  await openMarked(page);
  const answer = page.waitForResponse("**/api/version");
  await reopenApp(page);
  expect((await (await answer).json()).version).toBeTruthy();
  await page.waitForTimeout(500);
  expect(await isSamePage(page)).toBe(true);
});

test("mở lại app khi có bản mới: tải lại đúng một lần", async ({ page }) => {
  await serveNewVersion(page);
  await openMarked(page);
  const reloaded = page.waitForEvent("load");
  await reopenApp(page);
  await reloaded;
  expect(await isSamePage(page)).toBe(false);

  await openMarked(page);
  const answer = page.waitForResponse("**/api/version");
  await reopenApp(page);
  await answer;
  await page.waitForTimeout(500);
  expect(await isSamePage(page)).toBe(true);
});

test("có bản mới nhưng đang nhập dở hoặc đang chọn tệp: không tải lại", async ({ page }) => {
  await serveNewVersion(page);
  await openMarked(page);
  await page.locator("#identifier").fill("dang-go");
  await reopenApp(page);
  await page.waitForTimeout(800);
  expect(await isSamePage(page)).toBe(true);
  await expect(page.locator("#identifier")).toHaveValue("dang-go");

  await openMarked(page);
  await page.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    document.body.append(input);
    input.click();
  });
  await reopenApp(page);
  await page.waitForTimeout(800);
  expect(await isSamePage(page)).toBe(true);
});
