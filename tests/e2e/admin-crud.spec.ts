import { expect, test, type Page } from "@playwright/test";
import { closeDb, db, E2E_NAME_PREFIX, fixtures } from "./support/db";
import { loginAs, toVNDate } from "./support/ui";

test.describe.configure({ mode: "serial" });
test.afterAll(closeDb);

/** Dòng phòng ban có tên đúng bằng `name` (tên phòng ban cũng xuất hiện trong dòng team). */
const departmentRow = (page: Page, name: string) =>
  page.locator("details").filter({
    has: page.locator("summary").filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }),
  });

const countByName = async (table: "departments" | "holidays", name: string) =>
  (await db().query(`SELECT 1 FROM ${table} WHERE name = $1`, [name])).rowCount;

test("Quản trị nhân sự: thêm, đổi tên, xoá phòng ban", async ({ page }) => {
  const name = `${E2E_NAME_PREFIX} Phòng tạo mới ${Date.now()}`;
  const renamed = `${name} (đổi tên)`;

  await loginAs(page, fixtures().users.admin);
  await page.goto("/admin/hr?section=organization");

  await page.getByPlaceholder("Tên phòng ban").fill(name);
  await page.getByRole("button", { name: "Thêm", exact: true }).click();
  await expect(page.getByText("Đã thêm phòng ban.")).toBeVisible();
  const row = () => departmentRow(page, name);
  await expect(row()).toHaveCount(1);
  expect(await countByName("departments", name)).toBe(1);

  await row().locator("summary").click();
  await row().locator('input[name="name"]').fill(renamed);
  await row().getByRole("button", { name: "Đổi tên" }).click();
  // Dòng giữ nguyên (cùng id), tiêu đề đổi sang tên mới và hiện thông báo thành công.
  await expect(departmentRow(page, renamed).getByText("Đã cập nhật phòng ban.")).toBeVisible();
  await expect.poll(() => countByName("departments", renamed)).toBe(1);

  await page.reload();
  const renamedRow = departmentRow(page, renamed);
  await renamedRow.locator("summary").click();
  await renamedRow.getByRole("button", { name: "Xóa nếu chưa được sử dụng" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Xóa phòng ban" }).click();
  // Xoá thành công thì dòng phòng ban biến mất khỏi danh sách.
  await expect(renamedRow).toHaveCount(0);
  await expect.poll(() => countByName("departments", renamed)).toBe(0);
});

test("Không xoá được phòng ban còn nhân sự: báo lỗi trong form, dữ liệu giữ nguyên", async ({ page }) => {
  await loginAs(page, fixtures().users.admin);
  await page.goto("/admin/hr?section=organization");
  const row = departmentRow(page, `${E2E_NAME_PREFIX} Phòng kiểm thử`);
  await row.locator("summary").click();
  await row.getByRole("button", { name: "Xóa nếu chưa được sử dụng" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Xóa phòng ban" }).click();
  await expect(row.getByRole("alert")).toContainText("Chuyển nhân sự và team ra khỏi phòng ban");
  expect(await countByName("departments", `${E2E_NAME_PREFIX} Phòng kiểm thử`)).toBe(1);
});

test("Ngày lễ: thêm, sửa, xoá", async ({ page }) => {
  const { sundayDate } = fixtures();
  const name = `${E2E_NAME_PREFIX} Ngày lễ thử ${Date.now()}`;
  const renamed = `${name} (sửa)`;

  await loginAs(page, fixtures().users.admin);
  await page.goto("/holidays");

  await page.getByRole("button", { name: "Thêm ngày lễ" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("#name").fill(name);
  await dialog.locator("#startDate").fill(toVNDate(sundayDate));
  await dialog.locator("#endDate").fill(toVNDate(sundayDate));
  await dialog.getByRole("button", { name: "Thêm ngày lễ" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(name).filter({ visible: true }).first()).toBeVisible();
  expect(await countByName("holidays", name)).toBe(1);

  await page.getByRole("button", { name: `Chỉnh sửa ${name}` }).filter({ visible: true }).first().click();
  await dialog.locator("#name").fill(renamed);
  await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(renamed).filter({ visible: true }).first()).toBeVisible();
  expect(await countByName("holidays", renamed)).toBe(1);

  await page.getByRole("button", { name: `Xóa ngày lễ ${renamed}` }).filter({ visible: true }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Xóa", exact: true }).click();
  await expect(page.getByText(renamed)).toHaveCount(0);
  await expect.poll(() => countByName("holidays", renamed)).toBe(0);
});
