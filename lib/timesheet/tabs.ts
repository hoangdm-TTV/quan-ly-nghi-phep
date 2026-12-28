import "server-only";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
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
