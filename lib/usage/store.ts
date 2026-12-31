import { runInBatches } from "@/lib/db/batches";
import { query } from "@/lib/db/pool";
import type { UsageDevice, UsageEvent, UsageForm } from "@/lib/usage/events";

const RETENTION_DAYS = 180;

export type UsageStat = {
  form: UsageForm;
  device: UsageDevice;
  opened: number;
  submitted: number;
  rejected: number;
  failed: number;
  medianSeconds: number | null;
};

export async function recordUsageEvent(event: UsageEvent): Promise<void> {
  await query(
    `INSERT INTO usage_events (event, form, device, duration_seconds)
     VALUES ($1, $2, $3, $4)`,
    [
      event.event,
      event.form,
      event.device,
      event.event === "SUBMIT_OK" ? (event.durationSeconds ?? null) : null,
    ],
  );
}

export async function getUsageStats(days: number): Promise<UsageStat[]> {
  const result = await query<UsageStat>(
    `SELECT form, device,
            (COUNT(*) FILTER (WHERE event = 'FORM_OPEN'))::int AS opened,
            (COUNT(*) FILTER (WHERE event = 'SUBMIT_OK'))::int AS submitted,
            (COUNT(*) FILTER (WHERE event = 'SUBMIT_REJECTED'))::int AS rejected,
            (COUNT(*) FILTER (WHERE event = 'SUBMIT_FAILED'))::int AS failed,
            (PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY duration_seconds))::float AS "medianSeconds"
       FROM usage_events
      WHERE event_date > (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::int
      GROUP BY form, device
      ORDER BY form, opened DESC, device`,
    [days],
  );
  return result.rows;
}

/** Dọn hằng ngày (lib/maintenance/daily-cleanup.ts), trả về số dòng đã xóa. */
export async function purgeOldUsageEvents(): Promise<number> {
  return runInBatches(
    `DELETE FROM usage_events
      WHERE id IN (
        SELECT id FROM usage_events
         WHERE event_date < (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::int
         LIMIT $2
      )`,
    [RETENTION_DAYS],
  );
}
