import { runInBatches } from "@/lib/db/batches";
import { query } from "@/lib/db/pool";
import type { ActivitySection } from "./sections";

export const ACTIVITY_RETENTION_DAYS = 180;

/** Mỗi mục mỗi ngày chỉ một dòng nên gọi lặp lại không tăng dữ liệu. */
export async function recordActivityDay(userId: string, section: ActivitySection): Promise<void> {
  await query(
    `INSERT INTO user_activity_days (user_id, section) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [userId, section],
  );
}

/** Dọn hằng ngày (lib/maintenance/daily-cleanup.ts), trả về số dòng đã xóa. */
export async function purgeOldActivityDays(): Promise<number> {
  return runInBatches(
    `DELETE FROM user_activity_days
      WHERE (user_id, day, section) IN (
        SELECT user_id, day, section FROM user_activity_days
         WHERE day < (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::int
         LIMIT $2
      )`,
    [ACTIVITY_RETENTION_DAYS],
  );
}

export type ActivityUsage = {
  /** Ngày đầu tiên có số liệu; null khi chưa ghi gì. */
  recordedSince: string | null;
  /** Theo người: số ngày dùng trong kỳ, ngày dùng gần nhất, các mục xếp theo số ngày mở. */
  users: Map<string, { days: number; lastDay: string; sections: ActivitySection[] }>;
  /** Theo mục, trong kỳ. */
  sections: Array<{ section: ActivitySection; people: number; days: number }>;
};

export async function getActivityUsage(
  fromDate: string,
  toDate: string,
  userId: string | null = null,
): Promise<ActivityUsage> {
  const [users, sections] = await Promise.all([
    query<{ user_id: string; days: number; first_day: string; last_day: string }>(
      `SELECT user_id,
              (COUNT(DISTINCT day) FILTER (WHERE day BETWEEN $1::date AND $2::date))::int AS days,
              MIN(day)::text AS first_day, MAX(day)::text AS last_day
         FROM user_activity_days
        WHERE $3::uuid IS NULL OR user_id = $3::uuid
        GROUP BY user_id`,
      [fromDate, toDate, userId],
    ),
    query<{ user_id: string; section: ActivitySection; days: number }>(
      `SELECT user_id, section, COUNT(*)::int AS days
         FROM user_activity_days
        WHERE day BETWEEN $1::date AND $2::date AND ($3::uuid IS NULL OR user_id = $3::uuid)
        GROUP BY user_id, section
        ORDER BY days DESC, section`,
      [fromDate, toDate, userId],
    ),
  ]);

  const byUser: ActivityUsage["users"] = new Map(
    users.rows.map((row) => [row.user_id, { days: row.days, lastDay: row.last_day, sections: [] }]),
  );
  const bySection = new Map<ActivitySection, { people: number; days: number }>();
  for (const { user_id, section, days } of sections.rows) {
    byUser.get(user_id)?.sections.push(section);
    const total = bySection.get(section) ?? { people: 0, days: 0 };
    bySection.set(section, { people: total.people + 1, days: total.days + days });
  }
  return {
    recordedSince: users.rows.reduce<string | null>(
      (first, row) => (first === null || row.first_day < first ? row.first_day : first),
      null,
    ),
    users: byUser,
    sections: [...bySection]
      .map(([section, total]) => ({ section, ...total }))
      .sort((a, b) => b.days - a.days),
  };
}
