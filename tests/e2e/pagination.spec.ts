import { expect, test } from "@playwright/test";
import { closeDb, db, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

/** Các trang danh sách đơn dùng chung thanh phân trang: số trang, 10/20/50 dòng, giữ bộ lọc. */
const REASON = "E2E phân trang";
const clean = async () => {
  await db().query("DELETE FROM leave_requests WHERE reason LIKE $1", [`${REASON}%`]);
  await db().query("DELETE FROM out_office_requests WHERE reason LIKE $1", [`${REASON}%`]);
  await db().query("DELETE FROM ai_chat_logs WHERE question LIKE $1", [`${REASON}%`]);
};

test.beforeAll(async () => {
  await clean();
  const { id } = fixtures().users.staff;
  await db().query(
    `INSERT INTO leave_requests (employee_id, start_date, end_date, duration_days, contact_phone, reason, status)
     SELECT $1, DATE '2031-01-01' + n, DATE '2031-01-01' + n, 1, '0900000000', $2 || ' ' || n, 'REJECTED'
       FROM generate_series(1, 25) n`,
    [id, REASON],
  );
  await db().query(
    `INSERT INTO out_office_requests
       (employee_id, request_date, start_time, end_time, estimated_hours, request_kind, reason_type, reason, status)
     SELECT $1, DATE '2031-01-01' + n, '09:00', '10:00', 1, 'OUTING', 'WORK', $2 || ' ' || n,
            CASE WHEN n <= 12 THEN 'PENDING' ELSE 'REJECTED' END
       FROM generate_series(1, 25) n`,
    [id, REASON],
  );
});
test.afterAll(async () => {
  await clean();
  await closeDb();
});

for (const path of ["/leave", "/out-office"]) {
  test(`${path}: chuyển trang, đổi số dòng, giữ bộ lọc`, async ({ page }) => {
    const { admin, staff } = fixtures().users;
    await loginAs(page, admin);
    await page.goto(`${path}?tab=scope&employeeId=${staff.id}&view=range&from=2031-01-01&to=2031-12-31`);
    await expect(page.getByText("Hiển thị 1–20 trong 25 kết quả")).toBeVisible();
    await page.getByRole("link", { name: "2", exact: true }).click();
    await expect(page.getByText("Hiển thị 21–25 trong 25 kết quả")).toBeVisible();

    await page.getByLabel("Số dòng mỗi trang").selectOption("10");
    await expect(page.getByText("Hiển thị 1–10 trong 25 kết quả")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`employeeId=${staff.id}`));
    // Đổi trạng thái thì về trang 1 nhưng giữ số dòng đã chọn.
    await page.getByRole("link", { name: "Trang cuối" }).click();
    await expect(page.getByText("Hiển thị 21–25 trong 25 kết quả")).toBeVisible();
    await page.getByRole("link", { name: "Từ chối" }).click();
    await expect(page).toHaveURL(/status=REJECTED.*pageSize=10/);
    await expect(page.getByText(/^Hiển thị 1–10 trong/)).toBeVisible();
  });
}

test("hàng đợi duyệt: lọc nhân viên giữ số dòng, trang vượt quá thì về trang cuối", async ({ page }) => {
  const { admin, staff } = fixtures().users;
  await loginAs(page, admin);
  await page.goto(`/approvals/out-office?employeeId=${staff.id}&pageSize=10&page=99`);
  await expect(page.getByText(/^Hiển thị 11–\d+ trong \d+ kết quả$/)).toBeVisible();
  await page.getByRole("link", { name: "Xóa lọc" }).click();
  await expect(page).toHaveURL(/\/approvals\/out-office\?pageSize=10$/);
  await expect(page.getByText(/^Hiển thị 1–10 trong/)).toBeVisible();
});

test("chi tiết thống kê: phân trang giữ loại đơn và người đang xem", async ({ page }) => {
  const { admin, staff } = fixtures().users;
  await loginAs(page, admin);
  for (const type of ["leave", "out-office"]) {
    await page.goto(`/dashboard/details?type=${type}&status=REJECTED&employeeId=${staff.id}&from=2031-01-01&pageSize=10`);
    await page.getByRole("link", { name: "Trang sau" }).click();
    await expect(page.getByText(/^Hiển thị 11–/)).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`type=${type}.*status=REJECTED.*employeeId=${staff.id}.*page=2`));
  }
  await page.goto("/dashboard/details?type=approval&page=5");
  await expect(page.getByText(/^Hiển thị /)).toBeVisible();
  // Không còn ai ở trang này: về trang đầu thay vì bảng trống.
  await page.goto("/dashboard/leave-ranking?page=99");
  await expect(page).toHaveURL(/\/dashboard\/leave-ranking$/);
});

test("điện thoại 360px: nút chuyển trang nằm một hàng, danh sách một trang thì không có nút", async ({ page }) => {
  const { admin, staff } = fixtures().users;
  await page.setViewportSize({ width: 360, height: 740 });
  await loginAs(page, admin);
  // Đủ 7 trang để có cả hai dấu "...".
  await db().query(
    `INSERT INTO leave_requests (employee_id, start_date, end_date, duration_days, contact_phone, reason, status)
     SELECT $1, DATE '2032-01-01' + n, DATE '2032-01-01' + n, 1, '0900000000', $2 || ' ' || n, 'REJECTED'
       FROM generate_series(1, 65) n`,
    [staff.id, REASON],
  );
  const range = (from: string, to: string) => `/leave?tab=scope&employeeId=${staff.id}&view=range&from=${from}&to=${to}&pageSize=10`;
  const nav = page.getByRole("navigation", { name: "Phân trang" });
  await page.goto(`${range("2032-01-01", "2032-12-31")}&page=4`);
  await expect(nav.getByRole("link")).toHaveCount(5);
  const box = (await nav.boundingBox())!;
  expect(box.height).toBeLessThan(50);
  await nav.getByRole("link", { name: "7", exact: true }).click();
  await expect(page.getByText("Hiển thị 61–65 trong 65 kết quả")).toBeVisible();

  await page.goto(range("2031-01-02", "2031-01-05"));
  await expect(page.getByText("Hiển thị 1–4 trong 4 kết quả")).toBeVisible();
  await expect(nav).toHaveCount(0);
  await expect(page.getByLabel("Số dòng mỗi trang")).toHaveCount(0);
});

test("nhật ký AI: thanh phân trang chung, giữ ô tìm kiếm", async ({ page }) => {
  await db().query("INSERT INTO ai_chat_logs (question, status) SELECT $1 || ' ' || n, 'ok' FROM generate_series(1, 25) n", [REASON]);
  await loginAs(page, fixtures().users.admin);
  await page.goto(`/admin/ai-monitor?q=${encodeURIComponent(REASON)}&pageSize=10`);
  await page.getByRole("link", { name: "Trang cuối" }).click();
  await expect(page.getByText("Hiển thị 21–25 trong 25 kết quả")).toBeVisible();
  await page.locator('#nhat-ky select[name="filter"]').selectOption("error");
  await page.getByRole("button", { name: "Lọc", exact: true }).click();
  await expect(page).toHaveURL(/pageSize=10/);
  await expect(page.getByText("Không có câu hỏi phù hợp.")).toBeVisible();
});
