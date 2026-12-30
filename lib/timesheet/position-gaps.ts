import type { PoolClient } from "pg";
import { query } from "@/lib/db/pool";

/** Một người có Chức vụ trong app khác Bộ phận ở bảng công. */
export interface PositionGap {
  user_id: string;
  employee_code: string | null;
  full_name: string;
  /** "" khi hồ sơ chưa có chức vụ. */
  position: string;
  section: string;
  /** Tháng bảng công đem so, "YYYY-MM". */
  month: string;
}

const clean = (column: string) => `REGEXP_REPLACE(BTRIM(NORMALIZE(COALESCE(${column}, ''), NFC)), '\\s+', ' ', 'g')`;

/**
 * So Chức vụ với Bộ phận ở tháng gần nhất có tên người đó; khác chữ hoa/thường coi là giống.
 * Chỉ đọc, không tự sửa bên nào. Nơi gọi phải kiểm tra quyền.
 */
export async function getPositionGaps(client?: PoolClient): Promise<PositionGap[]> {
  const result = await query<PositionGap>(
    `WITH named AS (
       SELECT t.month, 1 AS source, r.user_id, ${clean("r.section")} AS section
         FROM timesheet_rows r JOIN timesheets t ON t.id = r.timesheet_id
        WHERE t.status <> 'DRAFT'
       UNION ALL
       SELECT month, 2, user_id, ${clean("section")} FROM attendance_rows
     ), latest AS (
       SELECT DISTINCT ON (user_id) user_id, section, month
         FROM named
        WHERE user_id IS NOT NULL AND section <> ''
        ORDER BY user_id, month DESC, source
     )
     SELECT u.id AS user_id, u.employee_code, u.full_name, ${clean("u.position")} AS position,
            l.section, TO_CHAR(l.month, 'YYYY-MM') AS month
       FROM latest l JOIN users u ON u.id = l.user_id
      WHERE u.is_active AND LOWER(${clean("u.position")}) <> LOWER(l.section)
      ORDER BY u.employee_code NULLS LAST, u.id`,
    [],
    client,
  );
  return result.rows;
}

export interface PositionGapGroup {
  position: string;
  section: string;
  people: PositionGap[];
}

/** Gom theo cặp Chức vụ – Bộ phận, cặp nhiều người đứng trước. */
export function groupPositionGaps(gaps: PositionGap[]): PositionGapGroup[] {
  const groups = new Map<string, PositionGapGroup>();
  for (const gap of gaps) {
    const key = `${gap.position}\n${gap.section}`.toLocaleLowerCase("vi");
    const group = groups.get(key) ?? { position: gap.position, section: gap.section, people: [] };
    group.people.push(gap);
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort(
    (a, b) => b.people.length - a.people.length || a.section.localeCompare(b.section, "vi"),
  );
}

/** Những chỗ khác mới xuất hiện so với lần trước (người mới lệch, hoặc Bộ phận đổi sang tên khác). */
export function newPositionGaps(before: PositionGap[], after: PositionGap[]): PositionGap[] {
  const keyOf = (gap: PositionGap) => `${gap.user_id}\n${gap.section.toLocaleLowerCase("vi")}`;
  const known = new Set(before.map(keyOf));
  return after.filter((gap) => !known.has(keyOf(gap)));
}
