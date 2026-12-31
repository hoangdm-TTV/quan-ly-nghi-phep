import { expect, test, type Page } from "@playwright/test";
import { closeDb, db, fixtures } from "./support/db";
import { loginAs } from "./support/ui";

/**
 * Lọc/phân trang phải chuyển trang mềm: tài liệu không tải lại (widget AI vẫn mở),
 * form khớp URL khi Back/Forward, và trang mở lâu không tự tải lại vô ích.
 */
test.afterAll(closeDb);
// Màn hình rộng để khung trợ lý AI (góc phải dưới) không che bộ lọc.
test.use({ viewport: { width: 2400, height: 1200 } });

/** Mở trợ lý AI và đánh dấu tài liệu hiện tại; tải lại trang là mất cả hai. */
async function openAssistant(page: Page) {
  await page.getByRole("button", { name: "Mở Trợ lý" }).click();
  await expect(page.getByRole("region", { name: "Trợ lý" })).toBeVisible();
  await page.evaluate(() => Object.assign(window, { __sameDocument: true }));
}

async function expectSameDocument(page: Page) {
  expect(await page.evaluate(() => "__sameDocument" in window)).toBe(true);
  await expect(page.getByRole("region", { name: "Trợ lý" })).toBeVisible();
}

const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name);

test("trang tổng quan: lọc, Back/Forward giữ đúng giá trị form", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.goto("/");
  await openAssistant(page);
  const form = page.getByRole("form", { name: /Lọc kỳ/ });
  const view = form.locator('[name="view"]');
  const leave = form.locator('[name="leaveStatus"]');
  const initialView = await view.inputValue();

  await view.selectOption("week");
  await expect.poll(() => param(page, "view")).toBe("week");
  await expect.poll(() => param(page, "weekDate")).not.toBeNull();
  const week = param(page, "weekDate");
  await form.getByRole("button", { name: "Tuần trước" }).click();
  await expect.poll(() => param(page, "weekDate")).not.toBe(week);

  await view.selectOption("year");
  await expect(form.locator('[name="year"]')).toBeVisible();
  await expect.poll(() => param(page, "view")).toBe("year");
  await form.locator('[name="year"]').fill("2025");
  await expect.poll(() => param(page, "year")).toBe("2025");

  await leave.selectOption({ index: 1 });
  const chosen = await leave.inputValue();
  await expect.poll(() => param(page, "leaveStatus")).toBe(chosen);
  await expectSameDocument(page);

  await page.goBack();
  await expect(leave).not.toHaveValue(chosen);
  await expect(form.locator('[name="year"]')).toHaveValue("2025");
  await page.goForward();
  await expect(leave).toHaveValue(chosen);
  for (let i = 0; i < 5; i++) await page.goBack();
  await expect(view).toHaveValue(initialView);
  await expectSameDocument(page);
});

test("trang tổng quan: khoảng ngày kéo đầu kia theo rồi mới gửi", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.goto("/?view=range&from=2026-01-01&to=2026-01-31");
  await openAssistant(page);
  await page.locator("#dashboard-from-date").fill("15/03/2026");
  await expect.poll(() => param(page, "from")).toBe("2026-03-15");
  expect(param(page, "to")).toBe("2026-03-15");
  await expectSameDocument(page);
});

test("danh sách đơn, chi tiết, báo cáo: lọc và Xóa lọc không tải lại trang", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  const { departmentId } = fixtures();

  for (const path of ["/leave", "/out-office"]) {
    await page.goto(`${path}?tab=scope`);
    await openAssistant(page);
    const department = page.locator('form select[name="departmentId"]');
    await department.selectOption(departmentId);
    await expect.poll(() => param(page, "departmentId")).toBe(departmentId);
    expect(param(page, "tab")).toBe("scope");
    await page.goBack();
    await expect(department).toHaveValue("");
    await page.goForward();
    await expect(department).toHaveValue(departmentId);
    await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
    await expect.poll(() => param(page, "departmentId")).toBeNull();
    await expect(department).toHaveValue("");
    await expectSameDocument(page);
  }

  await page.goto("/dashboard/details?type=out-office");
  await openAssistant(page);
  await page.locator("#details-sort").selectOption("delay");
  await expect.poll(() => param(page, "sort")).toBe("delay");
  await page.getByRole("link", { name: "Xóa lọc" }).click();
  await expect(page.locator("#details-sort")).toHaveValue("latest");
  await expectSameDocument(page);

  await page.goto("/reports");
  await openAssistant(page);
  await page.locator("#report-department").selectOption(departmentId);
  await expect.poll(() => param(page, "departmentId")).toBe(departmentId);
  await page.goBack();
  await expect(page.locator("#report-department")).toHaveValue("");
  await expectSameDocument(page);
});

test("nhân sự: tìm khi gõ, lọc, phân trang, Back", async ({ page }) => {
  // Đủ hơn 10 người để có trang 2; dọn cùng các tài khoản @e2e.test khác.
  await db().query(
    `INSERT INTO users (email, login_username, full_name, role, is_active, employment_status)
     SELECT 'filler' || n || '@e2e.test', 'e2e_filler' || n, 'E2E Người Thêm ' || n, 'STAFF', TRUE, 'ACTIVE'
       FROM generate_series(1, 12) AS n`,
  );
  await loginAs(page, fixtures().users.admin);
  await page.goto("/admin/hr");
  await openAssistant(page);
  const search = page.getByRole("textbox", { name: "Tìm nhân viên" });
  const department = page.locator('form:has(input[name="q"]:not([type="hidden"])) select[name="departmentId"]');

  await search.pressSequentially("E2E", { delay: 120 });
  await expect.poll(() => param(page, "q")).toBe("E2E");
  await expect(search).toBeFocused(); // đang gõ không bị mất con trỏ
  await expect(search).toHaveValue("E2E");

  await department.selectOption(fixtures().departmentId);
  await expect.poll(() => param(page, "departmentId")).toBe(fixtures().departmentId);
  expect(param(page, "q")).toBe("E2E");
  await page.getByRole("link", { name: "Xóa lọc" }).click();
  await expect(search).toHaveValue("");
  await expect(department).toHaveValue("");
  await page.goBack();
  await expect(search).toHaveValue("E2E");
  await expect(department).toHaveValue(fixtures().departmentId);

  // Gõ tiếp ngay sau khi đổi bộ lọc: không được mất bộ lọc vừa chọn.
  await page.getByRole("link", { name: "Xóa lọc" }).click();
  await expect(search).toHaveValue("");
  await department.selectOption(fixtures().departmentId);
  await search.pressSequentially("E2E");
  await expect.poll(() => param(page, "q")).toBe("E2E");
  expect(param(page, "departmentId")).toBe(fixtures().departmentId);
  await expect(search).toHaveValue("E2E");
  await expectSameDocument(page);

  for (const path of ["/admin/hr", "/employees"]) {
    await page.goto(path);
    await openAssistant(page);
    const pageSize = page.locator('select[name="pageSize"]');
    await pageSize.selectOption("10");
    await expect.poll(() => param(page, "pageSize")).toBe("10");
    const next = page.getByRole("link", { name: "Trang sau" });
    await expect(next).toHaveAttribute("aria-disabled", "false");
    await next.click();
    await expect.poll(() => param(page, "page")).toBe("2");
    await expect(page.locator('[aria-current="page"]').filter({ hasText: /^2$/, visible: true })).toBeVisible();
    await page.goBack();
    await expect(page.locator('[aria-current="page"]').filter({ hasText: /^1$/, visible: true })).toBeVisible();
    await page.goBack();
    await expect(pageSize).toHaveValue("20");
    await expectSameDocument(page);
  }
});

test("hạn mức phép: đổi năm thì ô nhập nạp số của năm mới", async ({ page }) => {
  const { staff, admin } = fixtures().users;
  const { rows } = await db().query<{ year: number }>(
    "SELECT EXTRACT(YEAR FROM now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS year",
  );
  const thisYear = rows[0].year;
  await db().query(
    "INSERT INTO leave_entitlements (user_id, leave_year, entitled_days) VALUES ($1, $2, 11), ($1, $3, 7)",
    [staff.id, thisYear, thisYear + 1],
  );
  await loginAs(page, admin);
  await page.goto("/admin/hr?section=leave");
  await openAssistant(page);
  const row = page.locator("form").filter({ has: page.locator(`input[name="userId"][value="${staff.id}"]`) });
  await expect(row.locator('[name="days"]')).toHaveValue(/^11(\.0+)?$/);
  await page.locator("#year").fill(String(thisYear + 1));
  await page.getByRole("button", { name: "Xem năm" }).click();
  await expect.poll(() => param(page, "year")).toBe(String(thisYear + 1));
  await expect(row.locator('[name="days"]')).toHaveValue(/^7(\.0+)?$/);
});

test("nhật ký AI: lọc rồi Back", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.goto("/admin/ai-monitor");
  await openAssistant(page);
  const search = page.locator('#nhat-ky [name="q"]');
  await search.fill("nghỉ phép");
  await search.press("Enter");
  await expect.poll(() => param(page, "q")).toBe("nghỉ phép");
  await page.goBack();
  await expect(search).toHaveValue("");
  await expectSameDocument(page);
});

test("mở trang lâu: chỉ tải lại khi số đếm đổi, badge cập nhật ngay từ API", async ({ page }) => {
  await loginAs(page, fixtures().users.manager);
  await page.clock.install();
  let polls = 0;
  let refreshes = 0;
  let changed = false;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/updates?*", async (route) => {
    polls++;
    const response = await route.fetch();
    const updates = await response.json();
    if (changed) updates.approvalCounts.leave = 77;
    await route.fulfill({ response, json: updates });
  });
  await page.goto("/profile");
  await page.waitForTimeout(1_000); // chờ hydrate xong, lượt hỏi nền đã chạy
  await page.route("**/profile?_rsc=*", async (route) => {
    if (!route.request().headers()["next-router-prefetch"]) {
      refreshes++;
      await held; // giữ lại để thấy badge đổi trước khi server trả lời
    }
    await route.continue();
  });

  for (let i = 1; i <= 16; i++) {
    const answered = page.waitForResponse("**/api/updates?*");
    await page.clock.runFor(15_000);
    await (await answered).finished();
    await page.waitForTimeout(50); // client đọc xong JSON rồi mới tới nhịp sau
  }
  expect(polls).toBeGreaterThanOrEqual(16);
  expect(refreshes).toBe(0); // 4 phút, số đếm không đổi

  changed = true;
  await page.clock.runFor(15_000);
  await expect(page.getByText("77", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect.poll(() => refreshes).toBe(1);
  release();
});
