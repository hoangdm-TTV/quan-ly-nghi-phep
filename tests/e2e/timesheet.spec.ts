import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { readSheetTabs } from "../../lib/timesheet/read-tabs";
import { timesheetFile } from "../unit/timesheet-workbook";
import { closeDb, db, fixtures } from "./support/db";
import { loginAs, logout } from "./support/ui";

/** Admin tải bảng công → xem điểm cần kiểm tra → chốt. Mọi vai trò khác không vào được phần này. */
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

/** Không thấy menu, mở link thì về trang chủ. */
async function expectNoAccess(page: Page) {
  await expect(page.getByRole("link", { name: /Công của tôi|Bảng công công ty|Dữ liệu chấm công/ })).toHaveCount(0);
  for (const name of ["mine", "company", "attendance", "sheets", "import"]) {
    await page.goto(`/timesheet/${name}`);
    await expect(page, name).toHaveURL(/:\d+\/$/);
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
  await db().query("DELETE FROM sheet_tabs");
  await db().query("DELETE FROM attendance_rows");
  await db().query("UPDATE timesheet_sync SET enabled = FALSE, file_id = NULL");
  await db().query("UPDATE users SET employee_code = NULL WHERE id = $1", [staff.id]);
  await db().query("UPDATE users SET role = 'TEAM_LEAD', roles = '{TEAM_LEAD}' WHERE id = $1", [lead.id]);
  await closeDb();
});

test("Admin tải lên, chốt công; nhân viên và Kế toán không vào được", async ({ page }) => {
  const { admin, staff, lead } = fixtures().users;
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

  await loginAs(page, admin);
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
  await expect(page.getByText("1/2 người đã gắn tài khoản")).toBeVisible();

  await page.goto("/timesheet/company");
  await checkLayout(page, "company");
  const diligence = page.locator('select[name="diligence"]');
  // Điện thoại: ô lọc thu gọn, bấm "Lọc" mới mở.
  await page.setViewportSize(PHONE);
  await expect(diligence).toBeHidden();
  await page.getByRole("button", { name: "Lọc", exact: true }).click();
  await expect(diligence).toBeVisible();
  await page.setViewportSize(DESKTOP);
  await diligence.selectOption("yes");
  await expect(page).toHaveURL(/diligence=yes/);
  await page.getByRole("link", { name: "Xóa lọc" }).click();
  await expect(page).not.toHaveURL(/diligence=/);
  await expect(diligence).toHaveValue("");
  // Kiểu xem từng ngày, số tổng lấy của Kế toán; lọc vẫn giữ kiểu xem.
  await page.getByRole("link", { name: "Từng ngày" }).click();
  const daily = page.getByRole("region", { name: "Bảng công từng ngày" });
  await expect(daily.locator("tbody")).toHaveCount(2);
  await expect(daily.getByRole("cell", { name: "23.5", exact: true })).toBeAttached();
  await checkLayout(page, "company-daily");
  await page.locator('select[name="diligence"]').selectOption("no");
  await expect(page).toHaveURL(/view=cong/);
  await page.goto("/timesheet/company");
  await page.getByRole("link", { name: /Người Chưa Có Tài Khoản/ }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/timesheet\/row\//);
  const otherRowUrl = page.url();
  await logout(page);

  for (const user of [staff, lead]) {
    await loginAs(page, user);
    await expectNoAccess(page);
    await page.goto(otherRowUrl);
    await expect(page.getByText("Người Chưa Có Tài Khoản")).toHaveCount(0);
    await logout(page);
  }
});

test("Admin đặt link, giờ đồng bộ; tháng chưa có số công nằm riêng ở Dữ liệu chấm công", async ({ page }) => {
  const { admin, staff } = fixtures().users;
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
  // Chức vụ khác Bộ phận: bấm tên thì mở đúng người ở Quản trị nhân sự.
  await page.locator("summary").filter({ hasText: "Bảng công: Dịch vụ" }).click();
  await expect(page.locator("#chuc-vu").getByRole("link", { name: staff.fullName })).toHaveAttribute("href", /\/admin\/hr\?section=employees&q=E2E01/);
  await checkLayout(page, "sync-admin");
  // Đổi cả nhóm: bỏ chọn hết thì không có nút, đổi xong nhóm biến mất và vẫn còn thông báo.
  const gapCard = page.locator("#chuc-vu");
  const pick = gapCard.getByRole("checkbox", { name: `Chọn ${staff.fullName}` });
  await pick.uncheck();
  await expect(gapCard.getByRole("button", { name: /^Đổi/ })).toHaveCount(0);
  await pick.check();
  await gapCard.getByRole("button", { name: "Đổi 1 người thành “Dịch vụ”" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Đổi Chức vụ" }).click();
  await expect(gapCard.getByText("Đã đổi Chức vụ của 1 người thành “Dịch vụ”.")).toBeVisible();
  await expect(gapCard.locator("summary").filter({ hasText: "Bảng công: Dịch vụ" })).toHaveCount(0);
  // Không bấm: máy chủ thử sẽ gọi Google thật. Kết quả đồng bộ do test tích hợp kiểm tra.
  await expect(page.getByRole("button", { name: "Đồng bộ ngay" })).toBeEnabled();

  // Tháng mới có giờ vào/ra không nằm chung với bảng công; link cũ tự chuyển sang đúng trang.
  await page.goto("/timesheet/attendance?month=2026-11");
  await expect(page).toHaveURL(/\/timesheet\/company\?month=2026-11/);
  // Có cả hai loại: trang chi tiết công hiện thêm giờ chấm để đối chiếu.
  const copyAttendance = () => db().query(
    `INSERT INTO attendance_rows (month, row_order, user_id, employee_code, employee_name, section, days)
     SELECT '2026-11-01', row_order, user_id, employee_code, employee_name, section, days FROM timesheet_rows
     ON CONFLICT DO NOTHING`,
  );
  await copyAttendance();
  await page.goto("/timesheet/company");
  await page.getByRole("link", { name: staff.fullName }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "Công từng ngày", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Giờ chấm công từng ngày" })).toBeVisible();
  await checkLayout(page, "row-compare");
  await db().query("UPDATE timesheet_rows SET totals = NULL");
  await db().query("UPDATE timesheets SET has_totals = FALSE");
  await page.goto("/timesheet/company");
  // Kế toán chưa tổng hợp: bảng công tính từ giờ chấm, bấm tên thì mở chi tiết chấm công.
  await expect(page.getByText("Tính từ giờ chấm", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tháng 11/2026" })).toHaveAttribute("aria-current", "page");
  await checkLayout(page, "company-computed");
  await page.getByRole("link", { name: staff.fullName }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/timesheet\/attendance\//);
  await page.goto("/timesheet/attendance?month=2026-11");
  await expect(page.getByRole("heading", { name: "Dữ liệu chấm công" })).toBeVisible();
  await expect(page.getByRole("cell", { name: /07:18/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Công tạm tính" })).toBeVisible();
  await checkLayout(page, "company-attendance");
  // Cuộn ngang: cột tên đứng yên, còn đường kẻ ngăn với các ngày.
  const table = page.getByRole("region", { name: "Dữ liệu chấm công" });
  await page.setViewportSize({ width: 768, height: 1024 });
  const nameCell = await table.evaluate((element) => {
    element.scrollTo(400, 0);
    const cell = element.querySelector("tbody td")!;
    const line = getComputedStyle(cell, "::after");
    return {
      scrolled: element.scrollLeft > 0,
      left: Math.round(cell.getBoundingClientRect().left - element.getBoundingClientRect().left),
      line: [line.content, line.width, line.position],
    };
  });
  expect(nameCell).toEqual({ scrolled: true, left: 0, line: ['""', "1px", "absolute"] });
  if (process.env.E2E_SHOTS) await table.screenshot({ path: path.join(process.env.E2E_SHOTS, "attendance-scrolled.png") });
  await page.setViewportSize(DESKTOP);
  await page.getByRole("link", { name: staff.fullName }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/timesheet\/attendance\//);
  await expect(page.getByRole("heading", { name: "Công tạm tính từ giờ chấm" })).toBeVisible();
  await checkLayout(page, "attendance-row");
  await page.getByRole("link", { name: "Quay lại" }).click();
  // Cùng dữ liệu, xem theo dạng bảng công; lọc và đổi kiểu xem không làm mất nhau.
  await page.getByRole("link", { name: "Bảng công tạm tính" }).click();
  const worked = page.getByRole("region", { name: "Bảng công từng ngày" });
  await expect(worked.getByRole("rowheader", { name: staff.fullName })).toBeVisible();
  await expect(worked.getByRole("columnheader", { name: /Ngày công/ })).toBeAttached();
  await checkLayout(page, "worked-sheet");
  await page.getByRole("textbox", { name: "Tìm nhân viên" }).fill(staff.fullName);
  await expect(page).toHaveURL(/view=cong.*q=|q=.*view=cong/);
  await expect(worked.locator("tbody")).toHaveCount(1);
  await page.goto("/timesheet/attendance?month=2026-11");

  // Bộ lọc và phân trang giống trang Danh bạ nhân sự.
  const cells = (text: string) => page.getByRole("cell", { name: new RegExp(text) });
  const param = (name: string) => new URL(page.url()).searchParams.get(name);
  await db().query(
    `INSERT INTO timesheet_rows (timesheet_id, row_order, employee_name, section, days)
     SELECT timesheet_id, 100 + n, 'Người Thêm ' || n, 'LÁI XE', days
       FROM timesheet_rows, generate_series(1, 12) AS n WHERE employee_code = 'E2E01'`,
  );
  await copyAttendance();
  await expect(page).toHaveURL(/attendance\?month/);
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
  // Phòng ban, team lấy theo tài khoản đã gắn; đổi phòng ban thì bỏ team cũ.
  const { departmentId, teamId } = fixtures();
  await page.locator('select[name="departmentId"]').selectOption(departmentId);
  await expect(page.getByText("trong 1 kết quả")).toBeVisible();
  await page.locator('select[name="teamId"]').selectOption(teamId);
  await expect.poll(() => param("teamId")).toBe(teamId);
  await expect(cells(staff.fullName)).toBeVisible();
  await page.locator('select[name="departmentId"]').selectOption({ label: "Chưa phân phòng ban" });
  await expect(page.getByText("trong 13 kết quả")).toBeVisible();
  expect(param("teamId")).toBe("");
  await page.getByRole("link", { name: "Xóa lọc" }).click();
  await expect(page.getByText("trong 14 kết quả")).toBeVisible();
  await page.locator('select[name="account"]').selectOption("none");
  await expect(cells(staff.fullName)).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('select[name="account"]')).toHaveValue("");
  await expect(cells(staff.fullName)).toBeVisible();
});

test("Admin xem bản sao mọi sheet", async ({ page }) => {
  const { admin } = fixtures().users;
  const people = Array.from({ length: 25 }, (_, index) => ({ code: `NV${index}`, name: `Người Số ${index}`, days: { 2: [8] } }));
  const tabs = readSheetTabs(timesheetFile(people, { extraSheets: ["Bảo vệ"] }));
  tabs[0].hidden = true;
  tabs[1].rows[3].notes = { 6: "Về muộn vì đi công tác" };
  for (const [position, tab] of tabs.entries()) {
    await db().query("INSERT INTO sheet_tabs (position, name, hidden, rows) VALUES ($1, $2, $3, $4::jsonb)", [
      position, tab.name, tab.hidden, JSON.stringify(tab.rows),
    ]);
  }
  await loginAs(page, admin);
  await page.goto("/timesheet/sheets");
  await expect(page.locator('select[name="tab"]')).toHaveValue("Tháng 11.2026");
  await expect(page.getByText("Về muộn vì đi công tác")).toBeVisible();
  await checkLayout(page, "sheets");
  // Cuộn trong bảng: tên, ca và hàng ngày vẫn nằm yên ở mép.
  const region = page.getByRole("region", { name: "Nội dung sheet" });
  const pinned = () => region.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const at = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
    return {
      name: Math.round(at("tbody th[scope=rowgroup]").left - box.left),
      shift: Math.round(at("tbody th[scope=row]").left - at("tbody th[scope=rowgroup]").right),
      head: Math.round(at("thead th:last-child").top - box.top),
    };
  });
  const before = await pinned();
  await region.evaluate((element) => element.scrollTo(600, 500));
  expect(await region.evaluate((element) => [element.scrollLeft > 100, element.scrollTop])).toEqual([true, 500]);
  expect(await pinned()).toEqual(before);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, "sheets-scrolled.png") });
  await page.getByRole("link", { name: "Trang sau" }).click();
  await expect(page.getByRole("rowheader", { name: "Người Số 24" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Nhân viên" })).toBeVisible();
  await page.getByRole("textbox", { name: "Tìm trong sheet" }).pressSequentially("nguoi so 17", { delay: 60 });
  await expect(page.getByText("Hiển thị 1–1 trong 1 kết quả")).toBeVisible();
  await page.locator('select[name="tab"]').selectOption({ label: "Bảo vệ (đang ẩn)" });
  await expect(page.getByText("Không tìm thấy dòng nào phù hợp.")).toBeVisible();
});

test("Bảo vệ thiếu lần chấm theo tiếng: trừ giờ công, giữ tăng ca", async ({ page }) => {
  const { admin } = fixtures().users;
  await db().query("DELETE FROM attendance_rows");
  await db().query("DELETE FROM sheet_tabs");
  const worked = ["05:16", "19:30", "", ""];
  const days = Array.from({ length: 30 }, (_, index) => ([1, 2].includes(index) ? worked : ["", "", "", ""]));
  const row = await db().query(
    `INSERT INTO attendance_rows (month, row_order, employee_name, section, days)
     VALUES ('2026-11-01', 0, 'Nguyễn Thái Nam', 'Bảo Vệ VP', $1::jsonb) RETURNING id`,
    [JSON.stringify(days)],
  );
  const lines = [["STT", "Họ tên", "02/11/2026", "Số tiếng bị trừ"], ["1", "Nguyễn Thái Nam", "Bảo vệ VP", "2"]];
  await db().query("INSERT INTO sheet_tabs (position, name, hidden, rows) VALUES (0, 'Bảo vệ', FALSE, $1::jsonb)", [
    JSON.stringify(lines.map((cells, index) => ({ n: index + 1, cells }))),
  ]);
  await loginAs(page, admin);
  await page.goto(`/timesheet/attendance/${row.rows[0].id}`);
  await expect(page.getByText("Đã trừ 2 giờ công vì thiếu lần chấm theo giờ: ngày 2 (2 giờ).")).toBeVisible();
  const tile = (label: string) => page.locator("dl > div").filter({ has: page.getByText(label, { exact: true }) });
  await expect(tile("Ca ngày")).toContainText("14 giờ");
  await expect(tile("Tăng ca ngày")).toContainText("6 giờ");
  await checkLayout(page, "attendance-hourly");
  // Bảng cả công ty cũng trừ như trang từng người.
  await page.goto("/timesheet/attendance?month=2026-11&view=cong");
  const daily = page.getByRole("region", { name: "Bảng công từng ngày" });
  await expect(daily.getByRole("cell", { name: "14", exact: true }).first()).toBeAttached();
});
