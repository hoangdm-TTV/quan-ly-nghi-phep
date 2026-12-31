import { expect, test, type Page } from "@playwright/test";
import { closeDb, fixtures, latestRequest } from "./support/db";
import { loginAs, submitWithReview, toVNDate } from "./support/ui";

/** Trình duyệt test là bản mới: gỡ các hàm iOS 12–15 chưa có để chắc phần bù (lib/browser/old-browsers.ts) còn chạy. */
test.use({ hasTouch: true });
test.afterAll(closeDb);

test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    const remove = (target: object, names: string[]) => names.forEach((name) => Reflect.deleteProperty(target, name));
    remove(HTMLFormElement.prototype, ["requestSubmit"]);
    remove(window, ["PointerEvent", "queueMicrotask", "BigInt64Array", "BigUint64Array"]);
    remove(Element.prototype, ["setPointerCapture", "releasePointerCapture"]);
    remove(MediaQueryList.prototype, ["addEventListener", "removeEventListener"]);
    Object.setPrototypeOf(MediaQueryList.prototype, Object.prototype);
    // Chặn Pointer Events thật; chỉ còn sự kiện do phần bù phát ra.
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
      window.addEventListener(type, (event) => event.isTrusted && event.stopImmediatePropagation(), true);
    }
  }),
);

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test("máy cũ: gửi được đơn nghỉ", async ({ page }) => {
  const errors = collectErrors(page);
  const { users, workDates } = fixtures();
  await loginAs(page, users.lead);
  await page.goto("/leave/new");
  await expect(page.getByAltText("Chữ ký mẫu của bạn")).toBeVisible();
  await page.locator("#startDate").fill(toVNDate(workDates[0]));
  await page.locator("#endDate").fill(toVNDate(workDates[0]));
  await page.locator("#contactPhone").fill("0912345678");
  await page.locator("#reason").fill("E2E gửi đơn từ máy cũ");
  await submitWithReview(page, "Ký và gửi đơn nghỉ phép");
  await expect(page).toHaveURL(/\/leave$/);
  expect((await latestRequest("leave_requests", users.lead.id))?.status).toBe("PENDING");
  expect(errors).toEqual([]);
});

test("máy cũ: đổi bộ lọc là danh sách lọc ngay", async ({ page }) => {
  const errors = collectErrors(page);
  const { users, departmentId } = fixtures();
  await loginAs(page, users.admin);
  await page.goto("/employees", { waitUntil: "networkidle" });
  await page.locator('select[name="departmentId"]').first().selectOption(departmentId);
  await expect(page).toHaveURL(new RegExp(`departmentId=${departmentId}`));
  expect(errors).toEqual([]);
});

test("máy cũ: ký tên bằng ngón tay được", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Cần CDP để giả lập ngón tay kéo.");
  const errors = collectErrors(page);
  await loginAs(page, fixtures().users.staff);
  await page.goto("/profile");
  await page.getByRole("button", { name: "Ký chữ ký khác" }).click();
  const canvas = page.getByLabel("Ô ký tên");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const client = await page.context().newCDPSession(page);
  const at = (step: number) => [{ x: box.x + 30 + step * 15, y: box.y + 25 + step * 5 }];
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
  for (let step = 1; step <= 8; step++) {
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(step) });
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const inked = await canvas.evaluate((element: HTMLCanvasElement) => {
    const { data } = element.getContext("2d")!.getImageData(0, 0, element.width, element.height);
    return data.some((value, index) => index % 4 === 3 && value > 0);
  });
  expect(inked).toBe(true);
  expect(errors).toEqual([]);
});
