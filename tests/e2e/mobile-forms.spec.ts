import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { phonePhoto } from "../support/phone-photo";
import { closeDb, db, fixtures, latestRequest, requestStatus } from "./support/db";
import { loginAs, submitWithReview, toVNDate } from "./support/ui";

/** Luồng tạo đơn / duyệt trên điện thoại nhỏ (cỡ iPhone SE). */
test.use({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
test.describe.configure({ mode: "serial" });

const cleanRequests = async () => {
  const { staff } = fixtures().users;
  for (const table of ["leave_requests", "out_office_requests"]) {
    await db().query(`DELETE FROM ${table} WHERE employee_id = $1`, [staff.id]);
  }
};
test.beforeAll(cleanRequests);
test.afterAll(async () => {
  await cleanRequests();
  await closeDb();
});

const LEAVE_SUBMIT = "Ký và gửi đơn nghỉ phép";
const signature = (page: Page) => page.getByAltText("Chữ ký mẫu của bạn");
const draftKeys = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("request-draft:")));

/** Chữ ký do client tải nên hiện ra là trang đã sẵn sàng; gõ sớm hơn thì React xoá chữ vừa gõ. */
async function openForm(page: Page, url: string) {
  await page.goto(url);
  await expect(signature(page)).toBeVisible();
}

async function fillLeave(page: Page, date: string, reason: string) {
  await openForm(page, "/leave/new");
  await page.locator("#startDate").fill(toVNDate(date));
  await page.locator("#reason").fill(reason);
}

test("nghỉ một ngày: tự điền Đến ngày, chọn buổi bằng một chạm, gửi xong xoá nháp", async ({ page }) => {
  const { users, workDates } = fixtures();
  await loginAs(page, users.staff);
  await fillLeave(page, workDates[0], "E2E khám bệnh buổi chiều");
  await expect(page.locator("#endDate")).toHaveValue(toVNDate(workDates[0]));
  await page.getByText("Buổi chiều", { exact: true }).click();
  await page.locator("#contactPhone").fill("0912345678");
  expect(await draftKeys(page)).toHaveLength(1);
  await submitWithReview(page, LEAVE_SUBMIT);
  await expect(page).toHaveURL(/\/leave$/);
  expect(await draftKeys(page)).toEqual([]);

  const saved = await db().query(
    "SELECT start_day_part, end_day_part, duration_days::float AS days FROM leave_requests WHERE employee_id = $1",
    [users.staff.id],
  );
  expect(saved.rows).toEqual([{ start_day_part: "AFTERNOON", end_day_part: "AFTERNOON", days: 0.5 }]);
});

test("máy chủ từ chối: giữ nguyên nội dung và cuộn tới lỗi, gửi lại vẫn cuộn", async ({ page }) => {
  const { users, workDates } = fixtures();
  await loginAs(page, users.staff);
  await fillLeave(page, workDates[0], "E2E đơn trùng ngày");
  // Số điện thoại lấy từ đơn trước.
  await expect(page.locator("#contactPhone")).toHaveValue("0912345678");
  await page.getByText("Buổi chiều", { exact: true }).click();
  await page.locator("#handoverNote").fill("E2E bàn giao");

  for (let attempt = 0; attempt < 2; attempt++) {
    await submitWithReview(page, LEAVE_SUBMIT);
    await expect(page.getByText(/đã có một đơn nghỉ phép khác/)).toBeInViewport();
    await expect(page.locator("#reason")).toHaveValue("E2E đơn trùng ngày");
    await expect(page.locator("#handoverNote")).toHaveValue("E2E bàn giao");
    await expect(page.locator("#contactPhone")).toHaveValue("0912345678");
    await expect(page.locator('input[name="startDayPart"]')).toHaveValue("AFTERNOON");
    await expect(page.getByRole("radio", { name: "Buổi chiều" })).toBeChecked();
  }
});

test("sửa đơn đang chờ bị từ chối: giữ nguyên các ô vừa sửa", async ({ page }) => {
  const { users, workDates } = fixtures();
  await loginAs(page, users.staff);
  const request = await latestRequest("leave_requests", users.staff.id);
  await page.goto(`/leave/${request!.id}`);
  const editor = page.locator("form").filter({ has: page.getByRole("button", { name: "Lưu thay đổi" }) });
  // Cùng một ngày mà bắt đầu buổi chiều, kết thúc buổi sáng: máy chủ không nhận.
  await editor.locator('select[name="endDayPart"]').selectOption("MORNING");
  await editor.locator('textarea[name="reason"]').fill("E2E lý do mới sửa");
  await editor.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(editor.locator("p.text-rose-700")).toBeVisible();
  await expect(editor.locator('textarea[name="reason"]')).toHaveValue("E2E lý do mới sửa");
  await expect(editor.locator('select[name="endDayPart"]')).toHaveValue("MORNING");
  await expect(editor.locator('input[name="startDate"]')).toHaveValue(workDates[0]);
});

test("mất mạng lúc gửi: ở lại form, giữ nội dung", async ({ page, context }) => {
  const { users, workDates } = fixtures();
  await loginAs(page, users.staff);
  await fillLeave(page, workDates[1], "E2E gửi lúc mất mạng");
  await context.setOffline(true);
  await submitWithReview(page, LEAVE_SUBMIT);
  await expect(page.getByText(/Chưa nhận được phản hồi từ máy chủ/)).toBeInViewport();
  await expect(page.locator("#reason")).toHaveValue("E2E gửi lúc mất mạng");
  await context.setOffline(false);
});

test("nháp: mở lại form thì còn, nghỉ nhiều ngày chọn lại buổi, đăng xuất thì mất", async ({ page }) => {
  const { users, workDates } = fixtures();
  await loginAs(page, users.staff);
  await fillLeave(page, workDates[0], "E2E nhập dở");
  await page.locator("#endDate").fill(toVNDate(workDates[2]));
  await page.locator("#endDayPart").selectOption("MORNING");
  await page.goto("/leave");
  await page.goto("/leave/new");
  await expect(page.getByText("Đã khôi phục nội dung bạn nhập dở.")).toBeVisible();
  await expect(page.locator("#reason")).toHaveValue("E2E nhập dở");
  await expect(page.locator("#endDate")).toHaveValue(toVNDate(workDates[2]));
  await expect(page.locator("#endDayPart")).toHaveValue("MORNING");

  await page.getByRole("button", { name: "Mở menu tài khoản" }).click();
  await page.getByRole("button", { name: "Đăng xuất" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await draftKeys(page)).toEqual([]);
});

test("hết phiên khi đang gửi: đăng nhập lại về đúng form và còn nháp", async ({ page, context }) => {
  const { users, password, workDates } = { ...fixtures() };
  await loginAs(page, users.staff);
  await fillLeave(page, workDates[1], "E2E hết phiên giữa chừng");
  await context.clearCookies();
  await submitWithReview(page, LEAVE_SUBMIT);
  await expect(page).toHaveURL(/\/login\?next=%2Fleave%2Fnew$/);
  await page.locator("#identifier").fill(users.staff.username);
  await page.locator("#password").fill("mat-khau-sai-123");
  await page.getByRole("button", { name: "Đăng nhập hệ thống" }).click();
  await expect(page.getByText("Tên đăng nhập hoặc mật khẩu không chính xác")).toBeVisible();
  await expect(page.locator("#identifier")).toHaveValue(users.staff.username);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Đăng nhập hệ thống" }).click();
  await expect(page).toHaveURL(/\/leave\/new$/);
  await expect(page.locator("#reason")).toHaveValue("E2E hết phiên giữa chừng");
});

test("ra ngoài: nút giờ nhanh, gửi được, trang chủ nhắc bước tiếp theo, tải ảnh lúc về để hoàn tất", async ({ page }) => {
  const { users } = fixtures();
  await loginAs(page, users.staff);
  await openForm(page, "/out-office/new");
  await page.locator("#startTime").fill("14:00");
  await page.getByRole("button", { name: "+1 giờ" }).click();
  await expect(page.locator("#endTime")).toHaveValue("15:00");
  await page.locator("#reason").fill("E2E gặp khách hàng");
  await expect(signature(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Mở Trợ lý" })).toBeHidden();
  await submitWithReview(page, "Ký và gửi đơn xin ra ngoài");
  await expect(page).toHaveURL(/\/out-office$/);

  const request = await latestRequest("out_office_requests", users.staff.id);
  await db().query("UPDATE out_office_requests SET status = 'APPROVED' WHERE id = $1", [request!.id]);
  await page.goto("/");
  await expect(page.getByText("Đơn đã duyệt: đưa Bảo vệ xem trước khi ra")).toBeVisible();
  await db().query("UPDATE out_office_requests SET actual_departure_at = NOW() WHERE id = $1", [request!.id]);
  await db().query("DELETE FROM photo_consents WHERE user_id = $1", [users.staff.id]);
  await page.goto("/");
  await page.getByText("Bạn đã quay lại? Tải ảnh Timemark để hoàn tất").click();
  await expect(page).toHaveURL(new RegExp(`/out-office/${request!.id}#return-photo$`));
  await expect(page.locator("#return-photo")).toBeInViewport();
  // Lần đầu gửi ảnh phải đồng ý trước; đồng ý xong thì hiện ngay chỗ chọn ảnh.
  await expect(page.locator('input[name="photo"]')).toHaveCount(0);
  if (process.env.E2E_SHOTS) {
    await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `return-consent-${test.info().project.name}.png`), fullPage: true });
  }
  await page.getByRole("button", { name: "Tôi đồng ý" }).click();

  const photo = await phonePhoto(new Date()).toBuffer();
  await page.locator('input[name="photo"]').setInputFiles({ name: "timemark.jpg", mimeType: "image/jpeg", buffer: photo });
  await page.getByRole("button", { name: "Gửi ảnh xác nhận đã về" }).click();
  await expect.poll(() => requestStatus("out_office_requests", request!.id)).toBe("COMPLETED");
  // Trình duyệt mở được ảnh đã lưu, và đó là bản thu nhỏ (ảnh gửi lên rộng 1600).
  const saved = page.getByAltText("Ảnh Timemark xác nhận đã về");
  await saved.scrollIntoViewIfNeeded();
  await expect.poll(() => saved.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1280);

  await db().query("UPDATE out_office_requests SET return_photo_data = NULL WHERE id = $1", [request!.id]);
  await page.reload();
  await expect(page.getByText("Ảnh đã tự xóa vì hết hạn giữ.")).toBeVisible();
  await expect(saved).toHaveCount(0);
});

test("ra ngoài bị từ chối: giữ loại đơn và mục đích đã chọn, sửa giờ rồi gửi lại được", async ({ page }) => {
  const { users } = fixtures();
  await loginAs(page, users.staff);
  await openForm(page, "/out-office/new");
  await page.getByText("Việc riêng", { exact: true }).click();
  await page.locator("#startTime").fill("14:30");
  await page.locator("#endTime").fill("15:30");
  await page.locator("#reason").fill("E2E việc riêng trùng giờ");
  await expect(signature(page)).toBeVisible();
  await submitWithReview(page, "Ký và gửi đơn xin ra ngoài");
  await expect(page.locator('form [role="alert"]').first()).toBeInViewport();
  await expect(page.locator('input[name="reasonType"][value="PERSONAL"]')).toBeChecked();
  await expect(page.locator('input[name="requestKind"][value="OUTING"]')).toBeChecked();
  await expect(page.locator("#reason")).toHaveValue("E2E việc riêng trùng giờ");

  await page.locator("#startTime").fill("15:30");
  await page.locator("#endTime").fill("16:30");
  await submitWithReview(page, "Ký và gửi đơn xin ra ngoài");
  await expect(page).toHaveURL(/\/out-office$/);
  const saved = await db().query(
    "SELECT request_kind, reason_type FROM out_office_requests WHERE employee_id = $1 AND reason = $2",
    [users.staff.id, "E2E việc riêng trùng giờ"],
  );
  expect(saved.rows).toEqual([{ request_kind: "OUTING", reason_type: "PERSONAL" }]);
});

test("quản lý: đơn chờ ở đầu trang chủ, nút Phê duyệt thấy ngay không cần cuộn", async ({ page }) => {
  await loginAs(page, fixtures().users.manager);
  await expect(page.getByRole("heading", { name: "Đơn cần bạn xử lý" })).toBeInViewport();
  await page.goto("/approvals/leave");
  const approve = page.getByRole("button", { name: "Phê duyệt" }).first();
  await expect(approve).toBeVisible();
  const box = (await approve.boundingBox())!;
  // 64px cuối là thanh điều hướng dưới.
  expect(box.y + box.height).toBeLessThanOrEqual(667 - 64);
});

test("số liệu sử dụng: có ghi, Admin xem được, nhân viên thì không", async ({ page }) => {
  const { users } = fixtures();
  await loginAs(page, users.staff);
  await page.goto("/admin/usage");
  await expect(page).toHaveURL(/\/$/);
  const events = await db().query<{ event: string }>("SELECT DISTINCT event FROM usage_events ORDER BY event");
  expect(events.rows.map((row) => row.event)).toEqual(
    expect.arrayContaining(["FORM_OPEN", "SUBMIT_OK", "SUBMIT_REJECTED"]),
  );
  await page.context().clearCookies();
  await loginAs(page, users.admin);
  await page.goto("/admin/usage");
  await expect(page.getByRole("heading", { name: "Đơn nghỉ phép" })).toBeVisible();
});
