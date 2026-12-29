import { expect, test, type Page } from "@playwright/test";
import { closeDb, fixtures } from "./support/db";
import { loginAs, logout } from "./support/ui";

/** Trợ lý AI: giả lập luồng trả lời trong trình duyệt, không gọi Gemini. */
test.afterAll(closeDb);

type FakeChat = {
  writes: number;
  aborted: boolean;
  requested: boolean;
  push: (event: object) => void;
  end: () => void;
};
const chat = <T>(page: Page, read: (fake: FakeChat) => T) =>
  page.evaluate(
    (source) => (0, eval)(`(${source})`)((window as unknown as { __chat: FakeChat }).__chat),
    read.toString(),
  ) as Promise<T>;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const encoder = new TextEncoder();
    let controller: ReadableStreamDefaultController<Uint8Array>;
    const fake: FakeChat = {
      writes: 0,
      aborted: false,
      requested: false,
      push: (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)),
      end: () => controller.close(),
    };
    Object.assign(window, { __chat: fake });
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("assistant-chat:")) fake.writes++;
      return setItem.call(this, key, value);
    };
    const realFetch = window.fetch;
    window.fetch = async (input, init) => {
      if (input !== "/api/assistant/chat") return realFetch(input, init);
      fake.requested = true;
      const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
      init?.signal?.addEventListener("abort", () => {
        fake.aborted = true;
        controller.error(new DOMException("Aborted", "AbortError"));
      });
      return new Response(body, { headers: { "Content-Type": "application/x-ndjson" } });
    };
  });
});

async function ask(page: Page) {
  await page.getByRole("button", { name: "Mở Trợ lý" }).click();
  await page.getByRole("textbox", { name: "Câu hỏi" }).fill("Xin chào");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  await expect.poll(() => chat(page, (c) => c.requested)).toBe(true);
}

const storedChats = (page: Page) =>
  page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("assistant-chat:")).length);

test("trợ lý: chỉ lưu lịch sử khi trả lời xong, đóng khung không mất câu trả lời", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  await ask(page);
  for (let i = 0; i < 20; i++) {
    await chat(page, (c) => c.push({ type: "delta", text: "chữ " }));
  }
  await expect(page.getByText(/(chữ ?){20}/)).toBeVisible();
  expect(await chat(page, (c) => c.writes)).toBe(0);

  await page.getByRole("button", { name: "Đóng trợ lý", exact: true }).click();
  await chat(page, (c) => { c.push({ type: "done", logId: null }); c.end(); });
  await expect.poll(() => chat(page, (c) => c.writes)).toBe(1);

  await page.reload();
  await page.getByRole("button", { name: "Mở Trợ lý" }).click();
  await expect(page.getByText(/(chữ ?){20}/)).toBeVisible();
});

test("trợ lý: đăng xuất giữa chừng thì huỷ và không ghi lại lịch sử", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  await ask(page);
  await chat(page, (c) => c.push({ type: "delta", text: "số liệu" }));
  await expect(page.getByText("số liệu")).toBeVisible();
  // Đăng xuất chuyển trang mềm nên `window.__chat` vẫn còn để kiểm tra.
  await logout(page);
  expect(await chat(page, (c) => c.aborted)).toBe(true);
  expect(await storedChats(page)).toBe(0);
});

test("trợ lý: rời khung dashboard giữa chừng thì huỷ, không báo lỗi", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await loginAs(page, fixtures().users.staff);
  await page.evaluate(() => Object.assign(window, { __sameDocument: true }));
  await ask(page);
  // Về trang đăng nhập bằng điều hướng mềm khi phiên hết hạn.
  await page.context().clearCookies();
  // Link ở menu trái: khung chat nổi có thể che link trong nội dung trang.
  await page.getByRole("link", { name: "Hồ sơ tài khoản" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => "__sameDocument" in window)).toBe(true);
  await expect.poll(() => chat(page, (c) => c.aborted)).toBe(true);
  expect(errors).toEqual([]);
});

test("trợ lý: không tải được mã khung chat thì báo trong khung, trang vẫn dùng được", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  await page.waitForLoadState("networkidle");
  await page.route("**/_next/static/chunks/**", (route) => route.abort());
  await page.getByRole("button", { name: "Mở Trợ lý" }).click();
  await expect(page.getByText("Không mở được trợ lý")).toBeVisible();
  await expect(page.getByText("Đơn của tôi", { exact: true }).first()).toBeVisible();
});

for (const { name, width, height, hasTouch } of [
  { name: "điện thoại", width: 375, height: 812, hasTouch: true },
  { name: "máy tính", width: 1366, height: 768, hasTouch: false },
]) {
  test.describe(`nút trợ lý trên ${name}`, () => {
    test.use({ viewport: { width, height }, hasTouch });

    test("kéo được, thả thì bám cạnh, nhớ chỗ, không mở nhầm khung chat", async ({ page }) => {
      await loginAs(page, fixtures().users.staff);
      await page.waitForLoadState("networkidle");
      const button = page.getByRole("button", { name: "Mở Trợ lý" });
      const panel = page.getByRole("region", { name: "Trợ lý" });
      const start = (await button.boundingBox())!;
      expect(start.x + start.width / 2).toBeGreaterThan(width / 2);

      const contentLeft = await page.locator("#noi-dung").evaluate((el) => el.getBoundingClientRect().left);
      await page.mouse.move(start.x + 20, start.y + 20);
      await page.mouse.down();
      await page.mouse.move(contentLeft + 90, 300, { steps: 6 });
      await page.mouse.up();
      await expect(panel).toBeHidden();
      await expect.poll(async () => Math.round((await button.boundingBox())!.x - contentLeft)).toBeLessThan(30);
      await button.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
      const moved = (await button.boundingBox())!;
      expect(moved.x).toBeGreaterThanOrEqual(contentLeft);
      expect(Math.abs(moved.y - 280)).toBeLessThan(4);

      await page.reload();
      await expect.poll(async () => Math.round((await button.boundingBox())!.x)).toBe(Math.round(moved.x));
      expect(Math.abs((await button.boundingBox())!.y - moved.y)).toBeLessThan(2);

      await button.click();
      await expect(panel).toBeVisible();
      const frame = (await panel.boundingBox())!;
      expect(frame.x).toBeGreaterThanOrEqual(contentLeft);
      expect(frame.x + frame.width).toBeLessThanOrEqual(width);
      await page.getByRole("button", { name: "Đóng trợ lý", exact: true }).click();
      await expect(button).toBeFocused();
    });
  });
}

test("nút trợ lý: cuộn xuống thì ẩn hẳn, cuộn lên thì hiện lại", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  await page.waitForLoadState("networkidle");
  // Trang đủ dài để không chạm cuối trang (tới cuối trang nút hiện lại).
  await page.locator("#noi-dung").evaluate((el) => (el.style.minHeight = "4000px"));
  const button = page.getByRole("button", { name: "Mở Trợ lý" });
  await page.mouse.move(640, 300);
  await page.mouse.wheel(0, 800);
  await expect(button).toHaveCSS("opacity", "0");
  await expect(button).toHaveCSS("pointer-events", "none");
  await page.mouse.wheel(0, -200);
  await expect(button).toHaveCSS("opacity", "1");
  await expect(button).toHaveCSS("pointer-events", "auto");
});
