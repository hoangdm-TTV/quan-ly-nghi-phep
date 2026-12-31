import { expect, test, type Page } from "@playwright/test";
import { closeDb, fixtures, latestRequest, requestStatus } from "./support/db";
import { loginAs, logout, queueCard, submitWithReview, toVNDate } from "./support/ui";

/**
 * Luồng nghiệp vụ chính: Nhân viên nộp đơn nghỉ phép → Trưởng phòng duyệt / từ chối
 * → Nhân viên thấy kết quả. Đơn ≤ 1 ngày nên chỉ cần một cấp duyệt.
 */
test.describe.configure({ mode: "serial" });
test.afterAll(closeDb);

async function submitLeave(
  page: Page,
  date: string,
  periods: { start: "MORNING" | "AFTERNOON"; end: "MORNING" | "AFTERNOON" },
  reason: string,
) {
  await page.goto("/leave/new");
  // Form dùng chữ ký mẫu của tài khoản E2E; chữ ký hiện ra là trang đã sẵn sàng nhận chữ.
  await expect(page.getByAltText("Chữ ký mẫu của bạn")).toBeVisible();
  await page.locator("#startDate").fill(toVNDate(date));
  await page.locator("#endDate").fill(toVNDate(date));
  // Nghỉ một ngày: chọn Cả ngày / Buổi sáng / Buổi chiều.
  const choice =
    periods.start !== periods.end ? "Cả ngày" : periods.start === "MORNING" ? "Buổi sáng" : "Buổi chiều";
  await page.getByText(choice, { exact: true }).click();
  await page.locator("#contactPhone").fill("0912345678");
  await page.locator("#reason").fill(reason);
  await submitWithReview(page, "Ký và gửi đơn nghỉ phép");
  await expect(page).toHaveURL(/\/leave$/);
}

test("nhân viên nộp đơn nghỉ nửa ngày → Trưởng phòng duyệt → đơn hoàn tất", async ({
  page,
  isMobile,
}) => {
  const { users, workDates } = fixtures();

  await loginAs(page, users.staff);
  await submitLeave(page, workDates[0], { start: "MORNING", end: "MORNING" }, "E2E nghỉ buổi sáng đi khám bệnh");
  const request = await latestRequest("leave_requests", users.staff.id);
  expect(request?.status).toBe("PENDING");
  // Danh sách có bản thẻ (điện thoại) và bản bảng (máy tính): lấy bản đang hiển thị.
  await expect(page.locator(`a[href="/leave/${request!.id}"]`).filter({ visible: true }).first()).toBeVisible();
  await logout(page);

  await loginAs(page, users.manager);
  await page.goto("/approvals/leave");
  const employee = page.locator('[id="/approvals/leave-employee"]');
  if (isMobile) {
    // Hàng đợi chỉ có đơn của một người: điện thoại ẩn bộ lọc để đơn lên cao hơn.
    await expect(employee).toBeHidden();
  } else {
    // Bộ lọc hàng đợi: chọn nhân viên → Back → Forward → Xóa lọc, không tải lại trang.
    await page.evaluate(() => Object.assign(window, { __sameDocument: true }));
    await employee.fill(users.staff.fullName);
    await page.getByRole("option", { name: users.staff.fullName }).click();
    await expect(page).toHaveURL(new RegExp(`employeeId=${users.staff.id}`));
    await page.goBack();
    await expect(employee).toHaveValue("");
    await page.goForward();
    await expect(employee).toHaveValue(users.staff.fullName);
    await page.getByRole("link", { name: "Xóa lọc" }).click();
    await expect(page).toHaveURL(/\/approvals\/leave$/);
    await expect(employee).toHaveValue("");
    expect(await page.evaluate(() => "__sameDocument" in window)).toBe(true);
  }
  const card = queueCard(page, `/leave/${request!.id}`);
  await expect(card).toContainText(users.staff.fullName);
  await expect(card).toContainText("0.5");
  // Hàng đợi duyệt ngay trong thẻ: Phê duyệt → ghi chú (tuỳ chọn) → Xác nhận duyệt.
  await card.getByRole("button", { name: "Phê duyệt" }).click();
  await card.getByPlaceholder("VD: Đồng ý cho nghỉ phép...").fill("E2E đồng ý");
  await card.getByRole("button", { name: "Xác nhận duyệt" }).click();
  // Đơn đã ký online hoàn tất ngay khi duyệt (đơn cũ chưa ký mới chờ nộp giấy).
  await expect.poll(() => requestStatus("leave_requests", request!.id)).toBe("COMPLETED");
  await expect(page.locator(`a[href="/leave/${request!.id}"]`)).toHaveCount(0);
  await logout(page);

  await loginAs(page, users.staff);
  await page.goto(`/leave/${request!.id}`);
  await expect(page.getByText("Đã hoàn tất").first()).toBeVisible();
});

test("Trưởng phòng từ chối đơn: bắt buộc lý do, nhân viên thấy trạng thái đã từ chối", async ({
  page,
}) => {
  const { users, workDates } = fixtures();

  await loginAs(page, users.staff);
  await submitLeave(page, workDates[1], { start: "MORNING", end: "AFTERNOON" }, "E2E nghỉ cả ngày việc gia đình");
  const request = await latestRequest("leave_requests", users.staff.id);
  expect(request?.status).toBe("PENDING");
  await logout(page);

  await loginAs(page, users.manager);
  await page.goto("/approvals/leave");
  const card = queueCard(page, `/leave/${request!.id}`);
  await card.getByRole("button", { name: "Từ chối", exact: true }).click();
  const reason = card.getByPlaceholder(/lý do từ chối/);
  const confirm = card.getByRole("button", { name: "Xác nhận từ chối" });

  // Bỏ trống lý do: trình duyệt chặn gửi.
  await confirm.click();
  expect(await reason.evaluate((el: HTMLTextAreaElement) => el.validity.valueMissing)).toBe(true);

  // Lý do quá ngắn: máy chủ trả lỗi rõ ràng, đơn vẫn chờ duyệt.
  await reason.fill("ko");
  await confirm.click();
  await expect(card.getByText("Lý do từ chối cần ít nhất 5 ký tự.")).toBeVisible();
  expect(await requestStatus("leave_requests", request!.id)).toBe("PENDING");
  await expect(reason).toHaveValue("ko");

  await reason.fill("E2E trùng lịch dự án quan trọng");
  await confirm.click();
  await expect.poll(() => requestStatus("leave_requests", request!.id)).toBe("REJECTED");
  await logout(page);

  await loginAs(page, users.staff);
  await page.goto(`/leave/${request!.id}`);
  await expect(page.getByText("Đã từ chối").first()).toBeVisible();
  await expect(page.getByText("E2E trùng lịch dự án quan trọng").first()).toBeVisible();
});

test("không cho nộp đơn trùng ngày với đơn đang hiệu lực", async ({ page }) => {
  const { users, workDates } = fixtures();
  await loginAs(page, users.staff);
  await page.goto("/leave/new");
  // Form dùng chữ ký mẫu của tài khoản E2E; chữ ký hiện ra là trang đã sẵn sàng nhận chữ.
  await expect(page.getByAltText("Chữ ký mẫu của bạn")).toBeVisible();
  await page.locator("#startDate").fill(toVNDate(workDates[0]));
  await page.locator("#endDate").fill(toVNDate(workDates[0]));
  await page.locator("#contactPhone").fill("0912345678");
  await page.locator("#reason").fill("E2E đơn trùng ngày");
  await submitWithReview(page, "Ký và gửi đơn nghỉ phép");

  await expect(page).toHaveURL(/\/leave\/new/);
  await expect(page.getByText(/đã có một đơn nghỉ phép khác/)).toBeVisible();
});
