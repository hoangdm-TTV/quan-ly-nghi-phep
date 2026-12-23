import { expect, test } from "@playwright/test";
import { closeDb, fixtures, latestRequest, requestStatus } from "./support/db";
import { loginAs, logout, queueCard, submitWithReview, toVNDate } from "./support/ui";

/** Nhân viên xin ra ngoài việc công → Trưởng nhóm phụ trách team duyệt. */
test.afterAll(closeDb);

test("đơn ra ngoài: nhân viên nộp → Trưởng nhóm duyệt → đơn đã duyệt", async ({ page }) => {
  const { users, workDates } = fixtures();

  await loginAs(page, users.staff);
  await page.goto("/out-office/new");
  await page.locator("#requestDate").fill(toVNDate(workDates[2]));
  await page.locator("#startTime").fill("09:00");
  await page.locator("#endTime").fill("10:30");
  await page.locator('input[name="reasonType"][value="WORK"]').check();
  await page.locator("#reason").fill("E2E gặp khách hàng ký hợp đồng");
  await expect(page.getByAltText("Chữ ký mẫu của bạn")).toBeVisible();
  await submitWithReview(page, "Ký và gửi đơn xin ra ngoài");
  await expect(page).toHaveURL(/\/out-office$/);

  const request = await latestRequest("out_office_requests", users.staff.id);
  expect(request?.status).toBe("PENDING");
  await logout(page);

  // Trưởng nhóm duyệt theo team mình phụ trách (không phải quản lý trực tiếp của nhân viên).
  await loginAs(page, users.lead);
  await page.goto("/approvals/out-office");
  const card = queueCard(page, `/out-office/${request!.id}`);
  await expect(card).toContainText(users.staff.fullName);
  // Hàng đợi ra ngoài duyệt ngay trong thẻ (không mở hộp thoại).
  await card.getByRole("button", { name: "Duyệt cho đi" }).click();
  await card.getByRole("button", { name: "Xác nhận cho ra ngoài" }).click();
  await expect.poll(() => requestStatus("out_office_requests", request!.id)).toBe("APPROVED");
  await logout(page);

  await loginAs(page, users.staff);
  await page.goto(`/out-office/${request!.id}`);
  await expect(page.getByText("E2E gặp khách hàng ký hợp đồng").first()).toBeVisible();
  await expect(page.getByText("Chờ duyệt", { exact: true })).toHaveCount(0);
});
