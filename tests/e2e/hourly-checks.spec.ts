import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { closeDb, db, fixtures } from "./support/db";
import { loginAs, logout } from "./support/ui";

/** Chrome cấp máy ảnh giả nên chụp được thật trong test. */
test.use({
  geolocation: { latitude: 21.028511, longitude: 105.854167, accuracy: 15 },
  permissions: ["geolocation", "camera"],
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
});

async function expectNoOverflow(page: Page, name: string) {
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${name} tràn ngang ở ${width}px`).toBeLessThanOrEqual(0);
    if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}-${width}.png`), fullPage: true });
  }
}

test.afterAll(async () => {
  for (const table of ["hourly_checks", "hourly_deleted_checks", "hourly_check_adjustments", "hourly_check_members", "photo_holds"]) {
    await db().query(`DELETE FROM ${table}`);
  }
  await closeDb();
});

test("Admin thêm người, nhân viên chụp ảnh có giờ và GPS, Admin xem ảnh và sửa số giờ trừ", async ({ page }) => {
  const { admin, staff } = fixtures().users;
  await db().query("DELETE FROM photo_consents WHERE user_id = $1", [staff.id]);
  await loginAs(page, admin);
  await page.goto("/timesheet/hourly?view=members");
  await page.getByText("Thêm từng người").click();
  await page.locator("#hourly-member").fill(staff.fullName);
  await page.getByRole("option", { name: staff.fullName }).click();
  const dateFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
  const today = dateFormat.format(new Date());
  const tomorrow = dateFormat.format(Date.now() + 24 * 60 * 60_000);
  await page.getByRole("button", { name: "Thêm vào danh sách" }).click();
  await expect(page.getByText(`Đã lưu, áp dụng từ ${tomorrow}.`)).toBeVisible();
  // Chưa tới ngày thì chưa chụp được; Admin đổi ngày áp dụng về hôm nay.
  await expect(page.locator("#hourly-reschedule-start")).toHaveValue(tomorrow);
  await page.setViewportSize({ width: 375, height: 812 });
  await expectNoOverflow(page, "hourly-reschedule");
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "hourly-reschedule.png") });
  // Chọn được cả ngày đã qua, cho từng người.
  await page.getByText("Sửa", { exact: true }).click();
  await page.getByLabel("Ngày bắt đầu chấm").fill("01/12/2026");
  await page.getByRole("button", { name: "Đổi ngày bắt đầu" }).click();
  await expect(page.getByText("Đã đổi ngày bắt đầu sang 01/12/2026.")).toBeVisible();
  await expect(page.getByText("Từ 01/12/2026")).toBeVisible();
  await expect(page.locator("#hourly-reschedule-start")).toHaveCount(0);
  if (process.env.E2E_SHOTS) {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByLabel("Ngày bắt đầu chấm").scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "hourly-move.png") });
  }
  await page.getByLabel("Ngày bắt đầu chấm").fill(tomorrow);
  await page.getByRole("button", { name: "Đổi ngày bắt đầu" }).click();
  await expect(page.getByText(`Từ ${tomorrow}`)).toBeVisible();
  await page.locator("#hourly-reschedule-start").fill(today);
  await page.getByRole("button", { name: "Đổi ngày cho 1 người" }).click();
  await expect(page.getByText(`Từ ${today}`)).toBeVisible();
  await expect(page.getByRole("heading", { name: staff.fullName })).toBeVisible();
  await expect(page.getByText("Chưa bấm đồng ý cho dùng ảnh nên chưa chấm được.")).toBeVisible();
  await expectNoOverflow(page, "hourly-members");
  await logout(page);

  await loginAs(page, staff);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("link", { name: /Chấm công theo giờ Hôm nay/ }).click();
  // Lần đầu: đọc thông báo và đồng ý thì mới hiện nút chụp.
  await expect(page.getByRole("heading", { name: "Đọc trước khi chấm công bằng ảnh" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Chụp ảnh chấm công" })).toHaveCount(0);
  await expectNoOverflow(page, "hourly-consent");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Tôi đồng ý" }).click();
  await expect(page.getByRole("button", { name: "Chụp ảnh chấm công" })).toBeVisible();
  await page.getByText("Ảnh và vị trí của bạn được dùng thế nào").click();
  await expect(page.getByText(/^Bạn đã đồng ý ngày/)).toBeVisible();
  await page.route("**/api/hourly-checks/address?*", (route) =>
    route.fulfill({ json: { address: "Phố Đinh Tiên Hoàng, Phường Hoàn Kiếm, Thành phố Hà Nội" } }));
  // Định vị quá rộng: chờ rồi vẫn cho chụp, tự đo tiếp; có lần đo chính xác thì tự hiện tên đường.
  await page.context().setGeolocation({ latitude: 21.028511, longitude: 105.854167, accuracy: 50_000 });
  await page.getByRole("button", { name: "Chụp ảnh chấm công" }).click();
  const dialog = page.getByRole("dialog", { name: "Chụp ảnh chấm công" });
  await expect(dialog.getByText("sai số còn 50 km...")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Chờ vị trí..." })).toBeDisabled();
  await expect(dialog.getByText("Đã có vị trí, sai số khoảng 50 km")).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByRole("button", { name: "Chụp", exact: true })).toBeEnabled();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "hourly-imprecise.png") });
  await page.context().setGeolocation({ latitude: 21.028511, longitude: 105.854167, accuracy: 15 });
  await expect(dialog.getByText("Phố Đinh Tiên Hoàng, Phường Hoàn Kiếm, Thành phố Hà Nội, sai số khoảng 15 m")).toBeVisible();
  await dialog.getByRole("button", { name: "Chụp", exact: true }).click();
  await expect(dialog.getByAltText("Ảnh vừa chụp")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "hourly-camera.png") });
  // Mất mạng lúc gửi: giữ ảnh để gửi lại.
  await page.context().setOffline(true);
  await dialog.getByRole("button", { name: "Gửi chấm công" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Chưa gửi được ảnh");
  await page.context().setOffline(false);
  await dialog.getByRole("button", { name: "Gửi chấm công" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã chấm khung giờ" })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /Xem ảnh khung giờ/ })).toHaveCount(1);
  await expectNoOverflow(page, "hourly-staff");
  // Nhân viên xem được ảnh của mình nhưng không xóa được.
  await page.getByRole("button", { name: /Xem ảnh khung giờ/ }).click();
  await expect(page.getByAltText("Ảnh chấm công")).toBeVisible();
  await expect(page.getByRole("button", { name: "Xóa lần chấm" })).toHaveCount(0);
  await page.goto("/timesheet/hourly");
  await expect(page).toHaveURL(/:\d+\/$/);
  await logout(page);

  await loginAs(page, admin);
  await page.goto("/timesheet/hourly");
  await page.getByRole("button", { name: /Xem ảnh khung giờ/ }).click();
  const photo = page.getByRole("dialog");
  await expect(photo.getByText("21.028511, 105.854167")).toBeVisible();
  await expect(photo.getByText("Chụp trong ứng dụng, giờ máy chủ")).toBeVisible();
  await expect.poll(() => photo.getByAltText("Ảnh chấm công").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(300);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "hourly-photo.png") });
  await photo.getByRole("button", { name: "Đóng" }).click();
  await page.getByText("Sửa số giờ trừ").click();
  await page.getByLabel("Số giờ trừ").fill("1.5");
  await page.getByLabel("Lý do").fill("Bỏ vị trí");
  await page.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(page.getByText("Admin đã sửa: trừ 1,5 giờ. Lý do: Bỏ vị trí.")).toBeVisible();
  await expectNoOverflow(page, "hourly-day");

  // Xóa lần chấm: Huỷ thì còn nguyên, đồng ý thì khung ảnh đóng và ô giờ trống lại.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: /Xem ảnh khung giờ/ }).click();
  await photo.getByRole("button", { name: "Xóa lần chấm" }).click();
  const confirm = page.getByRole("dialog", { name: /^Xóa lần chấm lúc/ });
  await expect(confirm).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "hourly-delete.png") });
  await confirm.getByRole("button", { name: "Huỷ" }).click();
  await expect(photo.getByAltText("Ảnh chấm công")).toBeVisible();
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "hourly-delete-button.png") });
  await photo.getByRole("button", { name: "Xóa lần chấm" }).click();
  await confirm.getByRole("button", { name: "Xóa lần chấm" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Xem ảnh khung giờ/ })).toHaveCount(0);
  expect((await db().query("SELECT 1 FROM hourly_checks")).rows).toHaveLength(0);

  // Lần đã xóa không tính công nhưng Admin vẫn mở được ảnh để đối chiếu.
  await expectNoOverflow(page, "hourly-deleted");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: /^Xem ảnh đã xóa lúc/ }).click();
  await expect(photo.getByText(new RegExp(`^${admin.fullName} đã xóa lúc`))).toBeVisible();
  await expect.poll(() => photo.getByAltText("Ảnh chấm công").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(300);
  await expect(photo.getByRole("button", { name: "Xóa lần chấm" })).toHaveCount(0);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "hourly-deleted-photo.png") });
  await photo.getByRole("button", { name: "Đóng" }).click();

  // Giữ ảnh khi có khiếu nại.
  await page.getByRole("link", { name: "Giữ ảnh" }).click();
  await expect(page.getByText("Chưa giữ ảnh của ai")).toBeVisible();
  await page.locator("#hold-employee").fill(staff.fullName);
  await page.getByRole("option", { name: staff.fullName }).click();
  await page.getByLabel("Lý do").fill("Khiếu nại công tháng này");
  await page.getByRole("button", { name: "Giữ ảnh" }).click();
  await expect(page.getByRole("heading", { name: staff.fullName })).toBeVisible();
  await expect(page.locator("#hold-employee")).toHaveValue("");
  await expect(page.getByLabel("Lý do")).toHaveValue("");
  await expectNoOverflow(page, "hourly-holds");
  await page.getByRole("button", { name: "Thôi giữ" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Thôi giữ" }).click();
  await expect(page.getByText("Chưa giữ ảnh của ai")).toBeVisible();
});

test("không cho máy ảnh, vị trí: báo rõ; người ngoài danh sách không thấy lối vào", async ({ browser }) => {
  const { staff, lead } = fixtures().users;
  await db().query(
    `INSERT INTO hourly_check_members (user_id, starts_on, required_hours, auto_deduct)
     SELECT $1, '2026-01-01', '{8,9}', TRUE WHERE NOT EXISTS (SELECT 1 FROM hourly_check_members WHERE user_id = $1)`,
    [staff.id],
  );
  const context = await browser.newContext({ permissions: [] });
  const page = await context.newPage();
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("x", "NotAllowedError"));
  });
  await loginAs(page, staff);
  const entry = page.getByRole("link", { name: /Chấm công theo giờ/ });
  await expect(entry.first()).toBeVisible();
  // Chưa tới ngày áp dụng thì không thấy lối vào.
  const { rows } = await db().query(
    "UPDATE hourly_check_members SET starts_on = starts_on + 3650 WHERE user_id = $1 RETURNING starts_on::text", [staff.id],
  );
  expect(rows).toHaveLength(1);
  await page.reload();
  await expect(page.getByRole("link", { name: "Tổng quan" }).first()).toBeVisible();
  await expect(entry).toHaveCount(0);
  await db().query("UPDATE hourly_check_members SET starts_on = starts_on - 3650 WHERE user_id = $1", [staff.id]);
  await page.goto("/hourly-check");
  await page.getByRole("button", { name: "Chụp ảnh chấm công" }).click();
  await expect(page.getByText(/chưa cho phép dùng máy ảnh/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Chụp|Chờ vị trí\.\.\.)$/ })).toBeDisabled();
  await page.getByRole("button", { name: "Đóng" }).click();
  await logout(page);
  await loginAs(page, lead);
  await expect(page.getByRole("link", { name: /Chấm công theo giờ/ })).toHaveCount(0);
  await page.goto("/hourly-check");
  await expect(page.getByText("Bạn không phải chấm công theo giờ")).toBeVisible();
  await context.close();
});
