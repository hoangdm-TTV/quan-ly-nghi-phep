import { expect, test, type Page } from "@playwright/test";
import { closeDb, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

/** Chạy trong các project điện thoại (375, 440 WebKit, 360): trang chính không được tràn ngang. */
test.afterAll(closeDb);

async function expectNoHorizontalOverflow(page: Page, path: string) {
  await page.goto(path);
  // Không chờ "networkidle": trang hỏi số đơn chờ duyệt định kỳ nên mạng không bao giờ rảnh.
  await expect(page.locator("main").first()).toBeVisible();
  await page.waitForTimeout(300); // chờ ảnh/biểu đồ phía client dựng xong
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${path} tràn ngang ${overflow}px`).toBeLessThanOrEqual(0);
}

test("nhân viên: trang chính hiển thị vừa màn hình điện thoại", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  for (const path of ["/", "/leave", "/leave/new", "/out-office", "/out-office/new", "/profile"]) {
    await expectNoHorizontalOverflow(page, path);
  }
});

test("quản trị: trang nhân sự và ngày lễ hiển thị vừa màn hình điện thoại", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  for (const path of [
    "/admin/hr",
    "/admin/hr?section=organization",
    "/admin/hr?section=leave",
    "/holidays",
    "/approvals/leave",
  ]) {
    await expectNoHorizontalOverflow(page, path);
  }
});

test("các trang có bộ lọc hiển thị vừa màn hình điện thoại, kể cả khi chọn khoảng ngày", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  for (const path of [
    "/?view=range&from=2026-01-01&to=2026-12-31",
    "/?view=week",
    "/leave?tab=scope&view=range&from=2026-01-01&to=2026-12-31",
    "/out-office?tab=scope&view=week",
    "/dashboard/details?type=out-office&sort=delay",
    "/dashboard/details?type=approval",
    "/dashboard/leave-ranking",
    "/approvals/out-office?pageSize=10",
    "/reports",
    "/employees?pageSize=10&page=2",
    "/admin/hr?pageSize=10&page=2",
    "/admin/ai-monitor",
    "/admin/reminders",
    "/admin/usage",
    "/admin/behavior",
    "/admin/behavior?tab=approvers&view=range&from=2026-01-01&to=2026-12-31",
    "/admin/behavior?tab=app&view=week",
    "/admin/behavior?tab=departments",
    "/admin/behavior?tab=praise",
    "/admin/behavior/settings",
  ]) {
    await expectNoHorizontalOverflow(page, path);
  }
});

test("chuông thông báo mở được và nằm gọn trong màn hình", async ({ page }) => {
  await loginAs(page, fixtures().users.staff);
  await page.getByRole("button", { name: "Thông báo" }).filter({ visible: true }).first().click();
  const panel = page.getByText(/Bạn đã xem hết thông báo|thông báo chưa đọc/).first();
  await expect(panel).toBeVisible();
  // Tải xong: hết chữ "Đang tải", không báo lỗi tải.
  await expect(page.getByText("Đang tải thông báo...")).toHaveCount(0);
  await expect(page.getByText("Không tải được thông báo")).toHaveCount(0);
  const box = await page.getByText("Thông báo", { exact: true }).first().boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
