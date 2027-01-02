import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/lib/db/pool";
import { deletePayrollAction, savePayrollAction } from "@/lib/payroll/actions";
import { DEFAULT_RATES } from "@/lib/payroll/settings";
import { getPayrollDepartments, getPersonalSettings, getPositionSettings } from "@/lib/payroll/store";
import { START_MONTH } from "@/lib/payroll/versions";
import { actAs, createWorld, form, ids, type UserKey } from "./support/world";

const FIELDS = {
  baseSalary: "8.000.000", responsibilityAllowance: "5000000", travelPerDay: "30.000",
  mealPerDay: "30.000", overtimeMealPerDay: "20.000", insuranceSalary: "6.000.000",
};
const SAVED = {
  baseSalary: 8_000_000, responsibilityAllowance: 5_000_000, travelPerDay: 30_000,
  mealPerDay: 30_000, overtimeMealPerDay: 20_000, insuranceSalary: 6_000_000,
};
const RATES = {
  night: "1,3", overtime: "1.75", nightOvertime: "1,8", sunday: "2", sundayNight: "2,3", holiday: "3", holidayNight: "3,9",
  insurancePercent: "10,5", unionPercent: "1", diligenceBonus: "300.000",
};
const BLANK = Object.fromEntries(Object.keys(FIELDS).map((name) => [name, ""]));
const NO_SETTINGS = Object.fromEntries(Object.keys(FIELDS).map((name) => [name, null]));
const OUTSIDERS: UserKey[] = ["staffA", "leadA", "managerA", "director", "accountant"];

let first = "";
let second = "";
const submit = (fields: Record<string, string>) => savePayrollAction({}, form({ from: START_MONTH, ...fields }));
const saveShared = (fields: Record<string, string> = {}) => submit({ kind: "shared", id: first, ...FIELDS, ...fields });
const saveOwn = (fields: Record<string, string>) => submit({ kind: "personal", id: ids.staffA, ...BLANK, ...fields });
const savePosition = (fields: Record<string, string>) =>
  submit({ kind: "position", id: first, position: "Lái xe", ...BLANK, ...fields });
const saveRates = (fields: Record<string, string> = {}) => submit({ kind: "rates", id: first, ...RATES, ...fields });
const remove = (kind: string, id: string, from: string) => deletePayrollAction({}, form({ kind, id, from }));

const departmentOf = async (id: string) => (await getPayrollDepartments()).find((item) => item.id === id)!;
const ownVersions = async () => {
  const { rows } = await pool.query("SELECT department_id FROM users WHERE id = $1", [ids.staffA]);
  return (await getPersonalSettings(rows[0].department_id)).get(ids.staffA);
};

beforeAll(async () => {
  await createWorld();
  const { rows } = await pool.query(
    "INSERT INTO departments (id, name) VALUES (gen_random_uuid(), 'Lương A'), (gen_random_uuid(), 'Lương B') RETURNING id",
  );
  [first, second] = rows.map((row) => row.id);
});
afterAll(() => pool.end());

it.each(OUTSIDERS)("%s không lưu, không xóa được", async (actor) => {
  actAs("admin");
  await saveShared();
  actAs(actor);
  for (const result of [
    await saveShared({ baseSalary: "1" }), await saveOwn({ baseSalary: "9.000.000" }), await savePosition({ baseSalary: "9.000.000" }), await saveRates(), await remove("shared", first, START_MONTH),
  ]) expect(result.error).toContain("Chỉ Admin");
  const department = await departmentOf(first);
  expect(department.settings).toEqual([{ from: START_MONTH, values: SAVED }]);
  expect(department.rates).toEqual([]);
  expect(await ownVersions()).toBeUndefined();
  expect((await getPositionSettings(first)).size).toBe(0);
});

describe("Admin", () => {
  it("mức chung: ô sai thì giữ mức cũ, lưu lại cùng tháng thì thay, có ghi nhật ký", async () => {
    actAs("admin");
    expect((await saveShared({ baseSalary: "0" })).error).toContain("Lương cơ bản");
    expect((await saveShared({ mealPerDay: "" })).error).toContain("Tiền ăn mỗi ngày làm");
    expect((await saveShared({ from: "" })).error).toContain("chọn tháng");
    expect((await departmentOf(first)).settings).toEqual([{ from: START_MONTH, values: SAVED }]);

    await pool.query("DELETE FROM audit_logs WHERE entity_type = 'PAYROLL_SETTINGS'");
    expect((await saveShared({ baseSalary: "8.500.000" })).success).toContain("từ đầu trở đi");
    expect((await departmentOf(first)).settings).toEqual([{ from: START_MONTH, values: { ...SAVED, baseSalary: 8_500_000 } }]);
    const { rows } = await pool.query("SELECT action, before_data, after_data FROM audit_logs WHERE entity_type = 'PAYROLL_SETTINGS'");
    expect(rows).toHaveLength(1);
    expect(rows[0].before_data).toEqual({ from: START_MONTH, ...SAVED });
    expect(rows[0].after_data.baseSalary).toBe(8_500_000);
  });

  it("mức mới từ một tháng không đổi bản cũ; xóa thì về bản cũ", async () => {
    actAs("admin");
    const [old] = (await departmentOf(first)).settings;
    expect((await saveShared({ from: "2027-01", baseSalary: "10.000.000" })).success).toContain("từ tháng 1/2027 trở đi");
    expect((await saveShared({ from: "2026-11", baseSalary: "9.000.000" })).success).toContain("từ tháng 11/2026 đến hết tháng 12/2026");
    expect((await departmentOf(first)).settings.map(({ from, values }) => [from, values.baseSalary])).toEqual([
      ["2027-01", 10_000_000], ["2026-11", 9_000_000], [START_MONTH, 8_500_000],
    ]);
    expect((await departmentOf(second)).settings).toEqual([]);

    expect((await remove("shared", first, "2027-01")).success).toBeTruthy();
    expect((await remove("shared", first, "2026-11")).success).toBeTruthy();
    expect((await remove("shared", first, "2026-11")).error).toContain("không còn");
    expect((await departmentOf(first)).settings).toEqual([old]);
    const { rows } = await pool.query("SELECT before_data FROM audit_logs WHERE action = 'DELETE_PAYROLL_SETTINGS'");
    expect(rows).toHaveLength(2);
  });

  it("phòng ban, nhân viên không có thật thì báo lỗi", async () => {
    actAs("admin");
    for (const id of ["", "abc", "00000000-0000-4000-8000-000000000000"]) {
      expect((await saveShared({ id })).error).toContain("Không tìm thấy phòng ban");
      expect((await saveOwn({ id })).error).toContain("Không tìm thấy nhân viên");
    }
    expect((await submit({ kind: "users", id: first, ...FIELDS })).error).toBeTruthy();
  });

  it("mức riêng: ô trống theo phòng; để trống hết từ một tháng là về mức chung từ tháng đó", async () => {
    actAs("admin");
    expect((await saveOwn({})).success).toBeTruthy();
    expect(await ownVersions()).toBeUndefined();

    const own = { ...NO_SETTINGS, baseSalary: 9_000_000, travelPerDay: 0 };
    expect((await saveOwn({ from: "2026-10", baseSalary: "9.000.000", travelPerDay: "0" })).success).toBeTruthy();
    expect((await saveOwn({ baseSalary: "abc" })).error).toContain("Lương cơ bản");
    expect((await saveOwn({ from: "2027-01" })).success).toBeTruthy();
    expect(await ownVersions()).toEqual([{ from: "2027-01", values: NO_SETTINGS }, { from: "2026-10", values: own }]);
  });

  it("hệ số: nhận dấu phẩy và dấu chấm, chỉ đổi phòng được sửa", async () => {
    actAs("admin");
    expect((await saveRates({ overtime: "15" })).error).toContain("Tăng ca ngày");
    expect((await saveRates({ insurancePercent: "101" })).error).toContain("BHXH");
    expect((await saveRates({ sunday: "" })).error).toContain("Chủ nhật ngày");
    expect((await departmentOf(first)).rates).toEqual([]);
    expect((await saveRates({ from: "2026-12" })).success).toBeTruthy();
    expect((await departmentOf(first)).rates).toEqual([
      { from: "2026-12", values: { ...DEFAULT_RATES, overtime: 1.75, holidayNight: 3.9, unionPercent: 1, diligenceBonus: 300_000 } },
    ]);
    expect((await departmentOf(second)).rates).toEqual([]);
  });

  it("mức chức vụ: tách theo phòng và chức vụ, tên viết khác hoa thường vẫn là một", async () => {
    actAs("admin");
    const level = (baseSalary: number) => ({ ...NO_SETTINGS, baseSalary });
    expect((await savePosition({ baseSalary: "7.000.000" })).success).toContain("mức của chức vụ");
    expect((await savePosition({ position: " LÁI  XE", baseSalary: "7.500.000" })).success).toBeTruthy();
    expect((await savePosition({ from: "2027-01", baseSalary: "8.000.000" })).success).toBeTruthy();
    expect((await savePosition({ position: "Tạp vụ", baseSalary: "6.000.000" })).success).toBeTruthy();
    expect(await getPositionSettings(first)).toEqual(new Map([
      ["lái xe", [{ from: "2027-01", values: level(8_000_000) }, { from: START_MONTH, values: level(7_500_000) }]],
      ["tạp vụ", [{ from: START_MONTH, values: level(6_000_000) }]],
    ]));
    expect((await getPositionSettings(second)).size).toBe(0);
    expect((await savePosition({ position: " " })).error).toContain("Không tìm thấy chức vụ");

    const removed = await deletePayrollAction({}, form({ kind: "position", id: first, position: "Lái xe", from: START_MONTH }));
    expect(removed.success).toBeTruthy();
    const left = await getPositionSettings(first);
    expect(left.get("lái xe")).toHaveLength(1);
    expect(left.get("tạp vụ")).toHaveLength(1);
    const { rows } = await pool.query("SELECT before_data FROM audit_logs WHERE action = 'DELETE_PAYROLL_POSITION_SETTINGS'");
    expect(rows).toEqual([{ before_data: { from: START_MONTH, position: "lái xe", ...level(7_500_000) } }]);
  });
});
