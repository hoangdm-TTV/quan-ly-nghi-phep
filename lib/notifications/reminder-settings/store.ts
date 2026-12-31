import "server-only";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { defaultReminderSettings, type ReminderSettings } from "./rules";

type SavedSettings = ReminderSettings & { updatedAt: string | null; updatedByName: string | null };

export async function getReminderSettings(): Promise<SavedSettings> {
  const { rows } = await query<SavedSettings>(
    `SELECT s.enabled, s.hour,
            TO_CHAR(s.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY') AS "updatedAt",
            u.full_name AS "updatedByName"
       FROM reminder_settings s
       LEFT JOIN users u ON u.id = s.updated_by
      WHERE s.id = 1`,
  );
  return rows[0] ?? { ...defaultReminderSettings(), updatedAt: null, updatedByName: null };
}

export async function saveReminderSettings({ enabled, hour }: ReminderSettings, actorId: string): Promise<void> {
  await withTransaction(async (client) => {
    const before = await query("SELECT enabled, hour FROM reminder_settings WHERE id = 1 FOR UPDATE", [], client);
    await query(
      `INSERT INTO reminder_settings (id, enabled, hour, updated_by) VALUES (1, $1, $2, $3)
       ON CONFLICT (id) DO UPDATE
         SET enabled = EXCLUDED.enabled, hour = EXCLUDED.hour, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [enabled, hour, actorId],
      client,
    );
    await query(
      `INSERT INTO audit_logs (actor_id, action, entity_type, before_data, after_data)
       VALUES ($1, 'UPDATE_REMINDER_SETTINGS', 'REMINDER_SETTINGS', $2::jsonb, $3::jsonb)`,
      [actorId, JSON.stringify(before.rows[0] ?? null), JSON.stringify({ enabled, hour })],
      client,
    );
  });
}
