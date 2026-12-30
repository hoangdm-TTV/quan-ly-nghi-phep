import { expect, test } from "@playwright/test";
import { closeDb, db, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

const clean = async () => {
  const { id } = fixtures().users.staff;
  await db().query("DELETE FROM out_office_requests WHERE employee_id = $1", [id]);
  await db().query("DELETE FROM behavior_notes WHERE user_id = $1", [id]);
  await db().query("DELETE FROM behavior_settings");
};

test.beforeAll(clean);
test.afterAll(async () => {
  await clean();
  await closeDb();
});

test("Admin xem mức, lý do rồi mở từng đơn của một người", async ({ page }) => {
  const { staff, admin } = fixtures().users;
  // Hôm nay nên luôn nằm trong "Tháng này"; về trễ thì tính cả Chủ nhật, đi muộn thì không.
  await db().query(
    `INSERT INTO out_office_requests
       (employee_id, request_date, start_time, end_time, estimated_hours, request_kind, reason_type, reason, status,
        actual_return_at)
     SELECT $1, d.day, '08:00', '08:30', 0.5, 'OUTING', 'PERSONAL', 'E2E hành vi', 'COMPLETED',
            (d.day + TIME '08:50') AT TIME ZONE 'Asia/Ho_Chi_Minh'
       FROM generate_series(1, 5), (SELECT (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day) d`,
    [staff.id],
  );
  await loginAs(page, admin);
  await page.goto("/admin/behavior?level=ATTENTION");
  const row = page.locator(`a[href^="/admin/behavior/${staff.id}"]`);
  await expect(row).toContainText("Ra ngoài về trễ 5 lần");
  await expect(row).toContainText("Cần chú ý");

  // Theo người: người khác thì không còn dòng này, chọn đúng người thì có.
  const person = page.getByRole("combobox", { name: "Nhân viên" });
  await person.fill("Kế Toán");
  await page.getByRole("option", { name: "E2E Kế Toán" }).click();
  await expect(row).toHaveCount(0);
  await person.fill("Nhân Viên");
  await page.getByRole("option", { name: "E2E Nhân Viên" }).click();
  await expect(row).toBeVisible();

  // Theo thời gian: hôm nay có 5 lần, năm ngoái không có.
  const viewSelect = page.getByLabel("Kiểu xem");
  await viewSelect.selectOption("day");
  await expect(page).toHaveURL(/view=day&dayDate=/);
  await expect(row).toContainText("Ra ngoài về trễ 5 lần");
  await viewSelect.selectOption("year");
  await expect(page).toHaveURL(/view=year/);
  await page.getByLabel("Năm", { exact: true }).fill(String(new Date().getFullYear() - 1));
  await expect(page.getByText("Không có nhân viên nào khớp bộ lọc.")).toBeVisible();
  await page.goBack();
  await expect(row).toBeVisible();

  // Theo phòng ban: đổi phòng ban thì bỏ người đang chọn.
  await page.getByLabel("Phòng ban", { exact: true }).selectOption({ label: "Chưa phân phòng ban" });
  await expect(page).toHaveURL(/departmentId=__UNASSIGNED__/);
  await expect(row).toHaveCount(0);
  await page.getByRole("link", { name: "Xóa lọc" }).click();
  await expect(row).toBeVisible();

  await row.click();
  await expect(page.getByRole("heading", { name: "Từng dấu hiệu" })).toBeVisible();
  await page.getByLabel("Kiểu xem").selectOption("week");
  await expect(page).toHaveURL(new RegExp(`/admin/behavior/${staff.id}\\?.*view=week`));
  // Danh sách dấu hiệu dùng thanh phân trang chung.
  await expect(page.getByText("Hiển thị 1–5 trong 5 kết quả")).toBeVisible();
  await page.locator('main a[href^="/out-office/"]').first().click();
  await expect(page).toHaveURL(/\/out-office\/[0-9a-f-]{36}$/);
});

test("chỉ Admin vào được, các vai trò khác bị đưa về trang chủ và không thấy mục trong menu", async ({ page }) => {
  const { users } = fixtures();
  for (const role of ["staff", "lead", "manager", "director", "accountant", "security"] as const) {
    await page.context().clearCookies();
    await loginAs(page, users[role]);
    await expect(page.getByRole("link", { name: "Đánh giá hành vi" })).toHaveCount(0);
    for (const path of ["/admin/behavior", "/admin/behavior/settings", `/admin/behavior/${users.staff.id}`]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/$/);
    }
  }
});

test("mở app được ghi một dòng mỗi mục mỗi ngày và hiện ở phần Dùng app", async ({ page }) => {
  const { staff, admin } = fixtures().users;
  await db().query("DELETE FROM user_activity_days WHERE user_id = $1", [staff.id]);
  const sections = async () =>
    (await db().query("SELECT section FROM user_activity_days WHERE user_id = $1 ORDER BY 1", [staff.id])).rows.map(
      (row) => row.section,
    );
  await loginAs(page, staff);
  await expect.poll(sections).toEqual(["HOME"]);
  await page.goto("/leave");
  await expect.poll(sections).toEqual(["HOME", "LEAVE"]);

  // Mở lại mục đã ghi hôm nay thì không gửi nữa.
  let sent = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/activity")) sent += 1;
  });
  await page.goto("/leave");
  await page.waitForTimeout(1000);
  expect(sent).toBe(0);

  await page.context().clearCookies();
  await loginAs(page, admin);
  await page.goto(`/admin/behavior/${staff.id}`);
  await expect(page.getByText(/Dùng app 1 ngày trong kỳ/)).toBeVisible();
  await page.goto("/admin/behavior/khong-phai-id");
  await expect(page.getByRole("heading", { name: "Dùng app" })).toHaveCount(0);
});

test("Admin ghi nhắc nhở, xem lại, đổi ngưỡng, xem phòng ban và tải Excel", async ({ page }) => {
  const { staff, admin } = fixtures().users;
  await clean();
  await loginAs(page, admin);
  await page.goto(`/admin/behavior/${staff.id}`);
  await page.getByText("Thêm ghi chú").click();
  await page.getByLabel("Lý do và nội dung trao đổi").fill("E2E nhắc đi muộn");
  await page.getByRole("button", { name: "Lưu ghi chú" }).click();
  await expect(page.getByText("E2E nhắc đi muộn", { exact: true }).last()).toBeVisible();
  await expect(page.getByText("Chưa đủ 7 ngày để so sánh trước và sau.")).toBeVisible();

  // Ghi chú cũ đã tới hẹn: hiện ở trang chính, đánh dấu xem lại thì hết.
  await db().query("UPDATE behavior_notes SET talked_on = talked_on - 10, review_on = talked_on - 1 WHERE user_id = $1", [staff.id]);
  await page.goto("/admin/behavior");
  await expect(page.getByRole("heading", { name: "Đến hẹn xem lại (1)" })).toBeVisible();
  await page.goto(`/admin/behavior/${staff.id}`);
  await expect(page.getByText(/9 ngày trước: \d+ dấu hiệu, 9 ngày sau: \d+ dấu hiệu/)).toBeVisible();
  await page.getByRole("button", { name: "Đã xem lại" }).click();
  await expect(page.getByRole("button", { name: "Đã xem lại" })).toHaveCount(0);
  await page.getByRole("button", { name: "Xóa", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Xóa", exact: true }).click();
  await expect(page.getByText("E2E nhắc đi muộn")).toHaveCount(0);

  await page.goto("/admin/behavior");
  await page.getByRole("link", { name: "Cài đặt", exact: true }).click();
  const watch = page.getByLabel("Theo dõi, từ");
  await watch.fill("9");
  await page.getByRole("button", { name: "Lưu cài đặt" }).click();
  await expect(page.getByText("Ngưỡng Cần chú ý phải lớn hơn ngưỡng Theo dõi.")).toBeVisible();
  await expect(watch).toHaveValue("9");
  await watch.fill("1");
  await page.getByLabel("Bị từ chối").uncheck();
  await page.getByRole("button", { name: "Lưu cài đặt" }).click();
  await expect(page.getByText(/Đã lưu cài đặt/)).toBeVisible();
  await page.reload();
  await expect(watch).toHaveValue("1");
  await expect(page.getByLabel("Bị từ chối")).not.toBeChecked();
  await page.getByRole("button", { name: "Trở về mặc định" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Trở về mặc định" }).click();
  await expect(watch).toHaveValue("3");

  await page.goto("/admin/behavior?tab=departments");
  await page.locator('main a[href*="departmentId="]').first().click();
  await expect(page).toHaveURL(/departmentId=/);
  await page.goto("/admin/behavior?tab=praise");
  await expect(page.getByRole("heading", { name: /tháng liên tiếp/ })).toBeVisible();
  await expect(page.getByLabel("Kiểu xem")).toHaveCount(0);

  await page.goto("/admin/behavior");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Tải Excel" }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^danh-gia-hanh-vi_.*\.xlsx$/);
});
