import { expect, test, type Page } from "@playwright/test";
import { closeDb, db, fixtures, requestStatus } from "./support/db";
import { loginAs } from "./support/ui";

/**
 * Mỗi vai trò làm việc chính của mình trên điện thoại, máy tính bảng (dọc, ngang), laptop, PC.
 * Chạy một lần trong project "desktop"; cỡ máy đổi theo từng nhóm test bên dưới.
 */
const DEVICES = {
  "điện thoại": { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  "máy tính bảng dọc": { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  "máy tính bảng ngang": { viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true },
  laptop: { viewport: { width: 1366, height: 768 } },
  PC: { viewport: { width: 1920, height: 1080 } },
} as const;

/** Trang chính của từng vai trò. */
const PAGES = {
  staff: ["/", "/leave", "/leave/new", "/out-office/new", "/profile"],
  lead: ["/", "/out-office?tab=scope", "/approvals/out-office", "/reports"],
  manager: ["/", "/leave?tab=scope", "/out-office?tab=scope", "/approvals/leave", "/employees"],
  director: ["/", "/leave?tab=scope", "/approvals/leave", "/approvals/leave/exceptions"],
  accountant: ["/", "/out-office?tab=scope", "/approvals/out-office/returns", "/dashboard/details?type=out-office"],
  security: ["/", "/out-office", "/approvals/out-office/departures"],
  admin: ["/", "/admin/hr", "/holidays", "/timesheet/company", "/approvals/leave"],
} as const;

const TODAY = "(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";

/** Đơn ra ngoài của nhân viên: chờ duyệt, chờ Bảo vệ (đã duyệt), chờ Kế toán (đã ra). */
async function newOuting(status: "PENDING" | "APPROVED", departed = false): Promise<string> {
  const result = await db().query<{ id: string }>(
    `INSERT INTO out_office_requests
       (employee_id, request_date, start_time, end_time, estimated_hours, request_kind, reason_type, reason, status, actual_departure_at)
     VALUES ($1, ${TODAY}, '09:00', '10:30', 1.5, 'OUTING', 'WORK', 'E2E đủ thiết bị', $2,
             CASE WHEN $3 THEN NOW() - INTERVAL '10 minutes' END)
     RETURNING id`,
    [fixtures().users.staff.id, status, departed],
  );
  return result.rows[0].id;
}

async function newLeave() {
  await db().query(
    `INSERT INTO leave_requests (employee_id, start_date, end_date, duration_days, contact_phone, reason, status)
     VALUES ($1, $2, $2, 1, '0912345678', 'E2E đủ thiết bị', 'PENDING')`,
    [fixtures().users.staff.id, fixtures().workDates[2]],
  );
}

async function clearRequests() {
  for (const table of ["leave_requests", "out_office_requests"]) {
    await db().query(`DELETE FROM ${table} WHERE employee_id = $1`, [fixtures().users.staff.id]);
  }
}

/** Nút và ô nhập thấp hơn 40px (chỉ tính phần tử trông như nút, bỏ qua chữ có liên kết). */
const smallTargets = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("main button, main select, main textarea, main input, header button, nav a"))
      .filter((element) => {
        if (element.matches("[type=hidden], [type=checkbox], [type=radio], .sr-only, .sr-only *")) return false;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        // Ô chọn ngày trong suốt nằm đè trong khung ô nhập: vùng chạm là cả khung.
        if (element.matches("[type=date]")) return false;
        return box.width > 0 && box.right > 0 && style.visibility !== "hidden" && box.height < 38;
      })
      .map((element) => `${element.tagName} "${(element.innerText || element.getAttribute("aria-label") || element.id).slice(0, 30)}" ${Math.round(element.getBoundingClientRect().height)}px`),
  );

test.beforeAll(clearRequests);
test.afterAll(async () => {
  await clearRequests();
  await closeDb();
});

for (const [device, options] of Object.entries(DEVICES)) {
  const isTouch = "hasTouch" in options;
  test.describe(device, () => {
    test.use(options);
    test.beforeEach(clearRequests);

    for (const role of Object.keys(PAGES) as Array<keyof typeof PAGES>) {
      test(`${role}: trang chính không tràn ngang${isTouch ? ", nút đủ lớn để chạm" : ""}`, async ({ page }) => {
        await newLeave();
        await newOuting("PENDING");
        await newOuting("APPROVED");
        await newOuting("APPROVED", true);
        await loginAs(page, fixtures().users[role]);
        for (const path of PAGES[role]) {
          await page.goto(path);
          await expect(page).toHaveURL((url) => url.pathname === path.split("?")[0]);
          await expect(page.locator("h1").first()).toBeVisible();
          await page.waitForTimeout(200);
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow, `${path} tràn ngang ${overflow}px`).toBeLessThanOrEqual(0);
          if (isTouch) expect(await smallTargets(page), `${path} có nút quá nhỏ`).toEqual([]);
        }
      });
    }

    test("Bảo vệ xác nhận ra, Kế toán xác nhận về bằng một lần bấm", async ({ page }) => {
      const id = await newOuting("APPROVED");
      const departed = async () =>
        (await db().query("SELECT actual_departure_at FROM out_office_requests WHERE id = $1", [id])).rows[0]
          .actual_departure_at;

      await loginAs(page, fixtures().users.security);
      await page.goto("/approvals/out-office/departures");
      await page.getByRole("button", { name: "Xác nhận bắt đầu ra" }).click();
      await expect.poll(departed).not.toBeNull();
      await expect(page.getByText("Không có đơn chờ xác nhận")).toBeVisible();

      await page.context().clearCookies();
      await loginAs(page, fixtures().users.accountant);
      await page.goto("/approvals/out-office/returns");
      await expect(page.getByLabel(/Giờ về thực tế/)).toBeHidden();
      await page.getByRole("button", { name: "Xác nhận đã quay lại" }).click();
      await expect.poll(() => requestStatus("out_office_requests", id)).toBe("COMPLETED");
    });

    test("Trưởng phòng thấy đủ giờ và trạng thái, duyệt được ngay trong danh sách", async ({ page }) => {
      const id = await newOuting("PENDING");
      await loginAs(page, fixtures().users.manager);
      await page.goto("/out-office?tab=scope");
      const list = page.locator("#all-requests");
      for (const target of [
        list.getByText("09:00 - 10:30").filter({ visible: true }),
        list.getByText("Chờ duyệt", { exact: true }).filter({ visible: true }),
        list.getByRole("button", { name: "Duyệt", exact: true }),
      ]) {
        await target.first().scrollIntoViewIfNeeded();
        // Phần tử nằm trên cùng tại đúng chỗ đó: không bị cột dính hay nút nổi che.
        expect(
          await target.first().evaluate((element) => {
            const box = element.getBoundingClientRect();
            const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            return element.contains(top) || Boolean(top?.contains(element));
          }),
        ).toBe(true);
      }
      await list.getByRole("button", { name: "Duyệt", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Xác nhận duyệt" }).click();
      await expect.poll(() => requestStatus("out_office_requests", id)).toBe("APPROVED");
    });
  });
}

test("Kế toán nhập giờ về khác thiếu lý do: báo lỗi, giữ nguyên giờ đã nhập", async ({ page }) => {
  await clearRequests();
  const id = await newOuting("APPROVED", true);
  await loginAs(page, fixtures().users.accountant);
  await page.goto("/approvals/out-office/returns");
  await page.getByText("Về vào giờ khác hoặc thêm ghi chú").click();
  const time = page.getByLabel(/Giờ về thực tế/);
  await time.fill("2020-01-01T10:00");
  await page.getByRole("button", { name: "Xác nhận đã quay lại" }).click();
  await expect(page.locator('form [role="alert"]')).toBeVisible();
  await expect(time).toHaveValue("2020-01-01T10:00");
  expect(await requestStatus("out_office_requests", id)).toBe("APPROVED");
});

test("chuyển hàng đợi: chỉ hiện hàng đợi được xử lý, menu chỉ tô sáng một mục", async ({ page }) => {
  const { users } = fixtures();
  const tabs = page.getByRole("navigation", { name: "Các hàng đợi cần xử lý" });
  await loginAs(page, users.admin);
  await page.goto("/approvals/leave");
  await expect(tabs.getByRole("link")).toHaveCount(4);
  await tabs.getByRole("link", { name: /Xác nhận về/ }).click();
  await expect(page).toHaveURL(/\/approvals\/out-office\/returns$/);
  await expect(tabs.getByRole("link", { name: /Xác nhận về/ })).toHaveAttribute("aria-current", "page");
  await expect(page.locator('aside nav a[aria-current="page"]')).toHaveText([/Xác nhận đã về/]);

  // Trưởng nhóm không duyệt nghỉ phép: không có lối sang trang không vào được.
  await page.context().clearCookies();
  await loginAs(page, users.lead);
  await page.goto("/approvals/out-office");
  await expect(page.getByRole("heading", { name: "Duyệt đơn ra ngoài" })).toBeVisible();
  await expect(tabs).toHaveCount(0);
});

test("bàn phím trên máy tính: bỏ qua menu, duyệt bằng Enter, thoát bằng Escape", async ({ page }) => {
  await clearRequests();
  const id = await newOuting("PENDING");
  await loginAs(page, fixtures().users.manager);
  await page.goto("/approvals/out-office");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Tới nội dung chính" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#noi-dung")).toBeFocused();

  await page.getByRole("button", { name: "Từ chối" }).click();
  await expect(page.locator('textarea[name="rejectionReason"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Duyệt cho đi" }).click();
  await page.keyboard.press("Enter");
  await expect.poll(() => requestStatus("out_office_requests", id)).toBe("APPROVED");
});
