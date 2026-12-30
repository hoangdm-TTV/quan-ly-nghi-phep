import "server-only";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { hourlyDeductions, hourlyGroupsInSheet, isHourlyTab } from "./hourly-sheet";
import type { SheetTab, SheetTabRow } from "./read-tabs";
import { lockTimesheets } from "./store";

/** Thay toàn bộ bản sao cũ: sheet đã xoá khỏi file thì cũng không còn trong app. */
export async function saveSheetTabs(tabs: SheetTab[]): Promise<void> {
  await withTransaction(async (client) => {
    await lockTimesheets(client);
    await query("DELETE FROM sheet_tabs", [], client);
    for (const [position, tab] of tabs.entries()) {
      await query(
        "INSERT INTO sheet_tabs (position, name, hidden, rows) VALUES ($1, $2, $3, $4::jsonb)",
        [position, tab.name, tab.hidden, JSON.stringify(tab.rows)],
        client,
      );
    }
  });
}

export interface SheetTabSummary {
  name: string;
  hidden: boolean;
  synced_at: Date;
}

/** Các sheet đã đồng bộ, theo thứ tự trong file. Nơi gọi phải kiểm tra quyền. */
export async function getSheetTabs(): Promise<SheetTabSummary[]> {
  const result = await query<SheetTabSummary>("SELECT name, hidden, synced_at FROM sheet_tabs ORDER BY position");
  return result.rows;
}

/** Nội dung một sheet. Nơi gọi phải kiểm tra quyền. */
export async function getSheetTabRows(name: string): Promise<SheetTabRow[]> {
  const result = await query<{ rows: SheetTabRow[] }>("SELECT rows FROM sheet_tabs WHERE name = $1", [name]);
  return result.rows[0]?.rows ?? [];
}

async function getHourlyTabs(): Promise<SheetTab[]> {
  const names = (await getSheetTabs()).map((tab) => tab.name).filter(isHourlyTab);
  if (!names.length) return [];
  const result = await query<SheetTab>(
    "SELECT name, hidden, rows FROM sheet_tabs WHERE name = ANY($1::text[]) ORDER BY position",
    [names],
  );
  return result.rows;
}

/** Số giờ Kế toán ghi trừ trong các sheet chấm theo tiếng. `people` phải là cả công ty. Nơi gọi phải kiểm tra quyền. */
export const getSheetDeductions = async (people: Array<{ id: string; employee_name: string }>, month: string) =>
  hourlyDeductions(await getHourlyTabs(), people, month);

/** Nhóm của từng người trong các sheet chấm theo tiếng. `people` phải là cả công ty. Nơi gọi phải kiểm tra quyền. */
export const getSheetHourlyGroups = async (people: Array<{ id: string; employee_name: string }>, month: string) =>
  hourlyGroupsInSheet(await getHourlyTabs(), people, month);
