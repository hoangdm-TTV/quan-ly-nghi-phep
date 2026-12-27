import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { timesheetFile } from "../unit/timesheet-workbook";
import { closeDb, db, fixtures } from "./support/db";
import { loginAs, logout } from "./support/ui";

/** Kế toán tải bảng công → xem điểm cần kiểm tra → công bố → nhân viên xem công của mình. */
const PHONE = { width: 375, height: 812 };
const DESKTOP = { width: 1440, height: 900 };

/** Đặt E2E_SHOTS=<thư mục> để chụp lại các trang khi sửa giao diện. */
async function checkLayout(page: Page, name: string) {
  for (const size of [PHONE, { width: 768, height: 1024 }, DESKTOP]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${name} tràn ngang ở ${size.width}px`).toBeLessThanOrEqual(0);
    if (process.env.E2E_SHOTS) {
      await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}-${size.width}.png`), fullPage: true });
    }
  }
}

test.beforeAll(async () => {
  const { staff, lead } = fixtures().users;
  await db().query("UPDATE users SET employee_code = 'E2E01' WHERE id = $1", [staff.id]);
  await db().query("UPDATE users SET role = 'ACCOUNTANT', roles = '{ACCOUNTANT}' WHERE id = $1", [lead.id]);
});
test.afterAll(async () => {
  const { staff, lead } = fixtures().users;
  await db().query("DELETE FROM timesheets");
  await db().query("UPDATE timesheet_sync SET enabled = FALSE, file_id = NULL");
  await db().query("UPDATE users SET employee_code = NULL WHERE id = $1", [staff.id]);
  await db().query("UPDATE users SET role = 'TEAM_LEAD', roles = '{TEAM_LEAD}' WHERE id = $1", [lead.id]);
  await closeDb();
});

test("Kế toán tải lên, công bố; nhân viên chỉ xem được công của mình", async ({ page }) => {
  const { staff, lead } = fixtures().users;
  const days = Object.fromEntries(
    Array.from({ length: 30 }, (_, index) => [index + 1, index % 7 === 0 ? [8, 2.5] : [7.5, 3]]),
  );
  Object.assign(days, {
    3: ["P"], 4: ["1/2KP", 1.5], 5: [7.3 / 24, 0.49], 10: [null, null, 8, 3], 24: ["NL", 8, null, 3],
  });
  const buffer = timesheetFile([
    { code: "E2E01", name: staff.fullName, days, totals: [23.5, 180, 66, 8, 3, 42, 0, 11, 0] },
    { code: "E2E99", name: "Người Chưa Có Tài Khoản Tên Rất Dài", days: { 2: ["?"] }, totals: [20, 160, 0, 0, 0, 0, 0, 0, 0] },
  ]);

  await loginAs(page, lead);
  await page.goto("/timesheet/import");
  await page.locator("#timesheet-month").selectOption("2026-11");
  await page.locator("#timesheet-file").setInputFiles({ name: "Bang cong.xlsx", mimeType: "application/octet-stream", buffer });
  await page.getByRole("button", { name: "Tải lên" }).click();
  await expect(page.getByText("Đã đọc 2 người của Tháng 11/2026")).toBeVisible();
  await page.locator("summary").filter({ hasText: "Lệch với đơn nghỉ phép" }).click();
  await expect(page.getByText("Ghi nghỉ phép nhưng không có đơn đã duyệt: ngày 3.")).toBeVisible();
  await checkLayout(page, "import");

  await page.getByRole("button", { name: "Chốt công", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Chốt công" }).click();
  await expect(page.getByText("1/2 người xem được")).toBeVisible();

  await page.goto("/timesheet/company");
  await checkLayout(page, "company");
  await page.getByRole("link", { name: /Người Chưa Có Tài Khoản/ }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/timesheet\/row\//);
  const otherRowUrl = page.url();
  await logout(page);

  await loginAs(page, staff);
  await page.goto("/timesheet/mine");
  await expect(page.getByRole("heading", { name: staff.fullName })).toBeVisible();
  await expect(page.getByText("23,5")).toBeVisible();
  await checkLayout(page, "mine");
  await expect(page.getByRole("link", { name: "Bảng công công ty" })).toHaveCount(0);
  await page.goto("/timesheet/company");
  await expect(page).toHaveURL(/\/timesheet\/mine/);
  await page.goto("/timesheet/import");
  await expect(page).toHaveURL(/\/timesheet\/mine/);
  await page.goto(otherRowUrl);
  await expect(page.getByText("Người Chưa Có Tài Khoản")).toHaveCount(0);
});

test("Admin đặt link và giờ đồng bộ; Kế toán thấy lịch nhưng không đổi được; nhân viên thấy Tạm tính", async ({ page }) => {
  const { admin, staff, lead } = fixtures().users;
  await loginAs(page, admin);
  await page.goto("/timesheet/import");
  await page.locator("#sync-link").fill("https://docs.google.com/spreadsheets/d/e2e-khong-co-that-1234567890/edit");
  // 23:59: máy chủ thử không tự chạy trong lúc test.
  await page.locator("#sync-time").fill("23:59");
  await page.getByLabel("Tự đồng bộ hằng ngày").check();
  await page.getByRole("button", { name: "Lưu cài đặt" }).click();
  await expect(page.getByText("Tự chạy lúc 23:59 hằng ngày")).toBeVisible();
  await page.reload();
  await page.locator("summary").filter({ hasText: "Cài đặt đồng bộ" }).click();
  await expect(page.locator("#sync-time")).toHaveValue("23:59");
  await expect(page.getByLabel("Tự đồng bộ hằng ngày")).toBeChecked();
  await db().query("UPDATE timesheets SET status = 'PROVISIONAL', source = 'SYNC', uploaded_by = NULL, issues = '[]'");
  await page.reload();
  await page.locator("summary").filter({ hasText: "Cài đặt đồng bộ" }).click();
  await checkLayout(page, "sync-admin");
  await logout(page);

  await loginAs(page, lead);
  await page.goto("/timesheet/import");
  await expect(page.getByText("Tự chạy lúc 23:59 hằng ngày")).toBeVisible();
  await expect(page.getByText("Cài đặt đồng bộ")).toHaveCount(0);
  // Không bấm: máy chủ thử sẽ gọi Google thật. Kết quả đồng bộ do test tích hợp kiểm tra.
  await expect(page.getByRole("button", { name: "Đồng bộ ngay" })).toBeEnabled();

  // Giữa tháng file chưa có số tổng: trang công ty hiện giờ vào/ra thay vì toàn dấu gạch.
  await db().query("UPDATE timesheet_rows SET totals = NULL");
  await page.goto("/timesheet/company");
  await expect(page.getByText("File tháng này chưa có số tổng")).toBeVisible();
  await expect(page.getByRole("cell", { name: /07:18/ })).toBeVisible();
  await checkLayout(page, "company-attendance");

  // Bộ lọc và phân trang giống trang Danh bạ nhân sự.
  const cells = (text: string) => page.getByRole("cell", { name: new RegExp(text) });
  const param = (name: string) => new URL(page.url()).searchParams.get(name);
  await db().query(
    `INSERT INTO timesheet_rows (timesheet_id, row_order, employee_name, section, days)
     SELECT timesheet_id, 100 + n, 'Người Thêm ' || n, 'LÁI XE', days
       FROM timesheet_rows, generate_series(1, 12) AS n WHERE employee_code = 'E2E01'`,
  );
  await page.reload();
  const search = page.getByRole("textbox", { name: "Tìm nhân viên" });
  await page.locator('select[name="pageSize"]').selectOption("10");
  await expect(page.getByText("Hiển thị 1–10 trong 14 kết quả")).toBeVisible();
  await page.getByRole("link", { name: "Trang sau" }).click();
  await expect(page.getByText("Hiển thị 11–14 trong 14 kết quả")).toBeVisible();
  await page.locator('select[name="section"]').selectOption({ label: "LÁI XE" });
  await expect(page.getByText("Hiển thị 1–10 trong 12 kết quả")).toBeVisible();
  await search.pressSequentially("them 12", { delay: 60 });
  await expect.poll(() => param("q")).toBe("them 12");
  await expect(search).toBeFocused();
  expect(param("section")).toBe("lái xe");
  expect(param("pageSize")).toBe("10");
  await expect(cells("Người Thêm 12")).toBeVisible();
  await checkLayout(page, "company-filtered");
  await page.getByRole("link", { name: "Xóa lọc" }).click();
  await expect(search).toHaveValue("");
  await page.locator('select[name="account"]').selectOption("none");
  await expect(cells(staff.fullName)).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('select[name="account"]')).toHaveValue("");
  await expect(cells(staff.fullName)).toBeVisible();
  await logout(page);

  await loginAs(page, staff);
  await page.goto("/timesheet/mine");
  await expect(page.getByText("Tạm tính", { exact: true })).toBeVisible();
  await checkLayout(page, "mine-provisional");
});
