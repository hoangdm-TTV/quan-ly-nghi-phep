import "server-only";
import { pool } from "@/lib/db/pool";
import { REMINDER_TEMPLATES } from "@/lib/notifications/templates";
import type { NotificationContent, NotificationRequestType } from "@/lib/notifications/types";

export type Reminder = {
  requestType: NotificationRequestType;
  requestId: string;
  recipients: string[];
  notification: NotificationContent;
};

/**
 * Đơn chờ xử lý hơn 24 giờ và chưa nhắc trong ngày `date`, kèm người nhận. Tìm người nhận
 * ngay trong SQL (không gọi recipients.ts từng đơn) vì một lượt cron có thể tới hàng nghìn đơn.
 */
export async function getReminderCandidates(date: string): Promise<Reminder[]> {
  const [leaveRows, outOfficeRows, returnConfirmationRows] = await Promise.all([
    pool.query<{ request_id: string; status: string; recipients: string[] }>(
      `SELECT lr.id AS request_id, lr.status, array_agg(DISTINCT recipient.id) AS recipients
         FROM leave_requests lr
         JOIN users applicant ON applicant.id = lr.employee_id
         JOIN users recipient ON recipient.is_active = TRUE AND recipient.employment_status = 'ACTIVE' AND recipient.id <> applicant.id
          -- Cùng quy tắc với leaveApprovers (recipients.ts): người duyệt là manager_id; Giám đốc khi đơn cần cấp 2.
          AND (
            (lr.status = 'APPROVED_BY_LEAD' AND 'DIRECTOR' = ANY(recipient.roles))
            OR (lr.status = 'PENDING' AND (
              recipient.id = applicant.manager_id
              OR (lr.requires_director_approval AND NOT ('DIRECTOR' = ANY(applicant.roles)) AND 'DIRECTOR' = ANY(recipient.roles))
            ))
          )
        WHERE lr.status IN ('PENDING','APPROVED_BY_LEAD') AND lr.updated_at < NOW() - INTERVAL '24 hours'
          AND NOT EXISTS (SELECT 1 FROM reminder_dispatches rd WHERE rd.request_type = 'LEAVE' AND rd.request_id = lr.id AND rd.reminder_date = $1::date)
        GROUP BY lr.id, lr.status ORDER BY MIN(lr.created_at) LIMIT 1000`,
      [date],
    ),
    pool.query<{ request_id: string; recipients: string[] }>(
      `SELECT oo.id AS request_id, array_agg(DISTINCT recipient.id) AS recipients
         FROM out_office_requests oo
         JOIN users applicant ON applicant.id = oo.employee_id
         JOIN users recipient ON recipient.is_active = TRUE AND recipient.employment_status = 'ACTIVE' AND recipient.id <> applicant.id
          -- Cùng quy tắc với outOfficeApprovers (recipients.ts): đơn ra ngoài gán cho manager_id.
          AND recipient.id = applicant.manager_id
        WHERE oo.status = 'PENDING' AND oo.updated_at < NOW() - INTERVAL '24 hours'
          AND NOT EXISTS (SELECT 1 FROM reminder_dispatches rd WHERE rd.request_type = 'OUT_OFFICE' AND rd.request_id = oo.id AND rd.reminder_date = $1::date)
        GROUP BY oo.id ORDER BY MIN(oo.created_at) LIMIT 1000`,
      [date],
    ),
    pool.query<{ request_id: string; recipients: string[] }>(
      `SELECT oo.id AS request_id,
              array_agg(DISTINCT recipient.id) FILTER (WHERE recipient.id IS NOT NULL) AS recipients
         FROM out_office_requests oo
         JOIN users applicant ON applicant.id = oo.employee_id
         LEFT JOIN users recipient
           ON recipient.is_active = TRUE
          AND recipient.employment_status = 'ACTIVE'
          AND recipient.id <> applicant.id
          AND (
            'ACCOUNTANT' = ANY(recipient.roles)
            OR (
              'ACCOUNTANT' = ANY(applicant.roles)
              AND recipient.id = oo.approver_id
              AND recipient.roles && ARRAY['MANAGER', 'DIRECTOR']::character varying(20)[]
              AND (
                SELECT COUNT(*)
                  FROM users accountant
                 WHERE 'ACCOUNTANT' = ANY(accountant.roles)
                   AND accountant.is_active = TRUE
                   AND accountant.employment_status = 'ACTIVE'
              ) = 1
            )
          )
        WHERE oo.status = 'APPROVED'
          AND oo.actual_departure_at IS NOT NULL
          AND oo.updated_at < NOW() - INTERVAL '24 hours'
          AND NOT EXISTS (
            SELECT 1 FROM reminder_dispatches rd
             WHERE rd.request_type = 'OUT_OFFICE'
               AND rd.request_id = oo.id
               AND rd.reminder_date = $1::date
          )
        GROUP BY oo.id
       HAVING COUNT(recipient.id) > 0
        ORDER BY MIN(oo.created_at)
        LIMIT 1000`,
      [date],
    ),
  ]);

  return [
    ...leaveRows.rows.map(({ request_id, status, recipients }) => ({
      requestType: "LEAVE" as const,
      requestId: request_id,
      recipients,
      notification: REMINDER_TEMPLATES.leaveApproval(request_id, status),
    })),
    ...outOfficeRows.rows.map(({ request_id, recipients }) => ({
      requestType: "OUT_OFFICE" as const,
      requestId: request_id,
      recipients,
      notification: REMINDER_TEMPLATES.outOfficeApproval(request_id),
    })),
    ...returnConfirmationRows.rows.map(({ request_id, recipients }) => ({
      requestType: "OUT_OFFICE" as const,
      requestId: request_id,
      recipients,
      notification: REMINDER_TEMPLATES.returnConfirmation(request_id),
    })),
  ];
}
