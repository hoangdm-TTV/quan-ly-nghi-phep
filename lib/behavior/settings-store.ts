import "server-only";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { behaviorSettingsSchema } from "./schemas";
import { DEFAULT_BEHAVIOR_SETTINGS, type BehaviorSettings } from "./settings";

export async function getBehaviorSettings(): Promise<BehaviorSettings> {
  const result = await query<{ settings: unknown }>("SELECT settings FROM behavior_settings WHERE id = 1");
  if (!result.rows[0]) return DEFAULT_BEHAVIOR_SETTINGS;
  const parsed = behaviorSettingsSchema.safeParse(result.rows[0].settings);
  if (parsed.success) return parsed.data;
  console.error("[Behavior Settings Error]", parsed.error.issues[0]?.message);
  return DEFAULT_BEHAVIOR_SETTINGS;
}

export async function saveBehaviorSettings(settings: BehaviorSettings, actorId: string): Promise<void> {
  await withTransaction(async (client) => {
    const before = await query("SELECT settings FROM behavior_settings WHERE id = 1 FOR UPDATE", [], client);
    const after = JSON.stringify(settings);
    await query(
      `INSERT INTO behavior_settings (id, settings, updated_by) VALUES (1, $1::jsonb, $2)
       ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [after, actorId],
      client,
    );
    await query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, before_data, after_data)
       VALUES ($1, 'UPDATE_BEHAVIOR_SETTINGS', 'BEHAVIOR_SETTINGS', $2::jsonb, $3::jsonb)`,
      [actorId, JSON.stringify(before.rows[0]?.settings ?? null), after],
      client,
    );
  });
}

/** Tên các bộ phận đang có trong giờ chấm công, mỗi tên một dòng dù viết hoa khác nhau. */
export async function getAttendanceSections(): Promise<string[]> {
  const result = await query<{ name: string }>(
    `SELECT DISTINCT ON (lower(btrim(section))) btrim(section) AS name
       FROM attendance_rows WHERE btrim(section) <> '' ORDER BY lower(btrim(section)), section`,
  );
  return result.rows.map(({ name }) => name);
}

export async function getExemptEmployees(): Promise<Array<{ id: string; full_name: string }>> {
  const result = await query<{ id: string; full_name: string }>(
    `SELECT u.id, u.full_name FROM behavior_attendance_exemptions e JOIN users u ON u.id = e.user_id
      ORDER BY u.full_name, u.id`,
  );
  return result.rows;
}

export async function setAttendanceExemption(userId: string, exempt: boolean, actorId: string): Promise<void> {
  if (exempt) {
    await query(
      `INSERT INTO behavior_attendance_exemptions (user_id, created_by) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [userId, actorId],
    );
  } else {
    await query("DELETE FROM behavior_attendance_exemptions WHERE user_id = $1", [userId]);
  }
}

export type EmployeeAttendance = { section: string | null; isExempt: boolean };

/** `section` null: người này chưa có trong bảng chấm công nào. */
export async function getEmployeeAttendance(userId: string): Promise<EmployeeAttendance> {
  const result = await query<EmployeeAttendance>(
    `SELECT (SELECT btrim(section) FROM attendance_rows WHERE user_id = $1 ORDER BY month DESC LIMIT 1) AS section,
            EXISTS (SELECT 1 FROM behavior_attendance_exemptions WHERE user_id = $1) AS "isExempt"`,
    [userId],
  );
  return result.rows[0];
}
