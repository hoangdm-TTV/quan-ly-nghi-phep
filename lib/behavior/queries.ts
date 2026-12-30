import "server-only";
import type { QueryResultRow } from "pg";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import { countsAsOneMonth, type BehaviorRange } from "./period";
import {
  summarizeSignals,
  type BehaviorSummary,
  type SignalCount,
  type SignalKind,
} from "./signals";
import type { BehaviorSettings } from "./settings";
import { SIGNALS_SQL, signalSettingsParam } from "./signals-sql";

/** Mọi hàm ở đây trả dữ liệu toàn công ty: nơi gọi phải kiểm tra `canManageHr` trước. */

/** Trùng mốc với thông báo nhắc duyệt (lib/notifications/reminders.ts). */
export const OVERDUE_HOURS = 24;

export type BehaviorEmployee = {
  id: string;
  full_name: string;
  employee_code: string | null;
  department_id: string | null;
  department_name: string | null;
  /** Có vai trò duyệt đơn: để lọc phần Người duyệt. */
  is_approver: boolean;
};

const EMPLOYEE_SELECT = `SELECT u.id, u.full_name, u.employee_code, u.department_id, d.name AS department_name,
              u.roles && ARRAY['TEAM_LEAD', 'MANAGER', 'DIRECTOR', 'ADMIN']::varchar[] AS is_approver
         FROM users u LEFT JOIN departments d ON d.id = u.department_id`;

export async function getBehaviorEmployees(): Promise<BehaviorEmployee[]> {
  const result = await query<BehaviorEmployee>(
    `${EMPLOYEE_SELECT} WHERE u.is_active AND u.employment_status = 'ACTIVE' ORDER BY u.full_name, u.id`,
  );
  return result.rows;
}

export async function getBehaviorEmployee(id: string): Promise<BehaviorEmployee | null> {
  const result = await query<BehaviorEmployee>(`${EMPLOYEE_SELECT} WHERE u.id = $1`, [id]);
  return result.rows[0] ?? null;
}

/**
 * Chạy truy vấn có `SIGNALS_SQL`. Tắt JIT vì PostgreSQL mất hơn 1 giây chỉ để biên dịch câu lệnh dài này,
 * lâu hơn cả lúc chạy.
 */
function querySignals<T extends QueryResultRow>(text: string, params: unknown[]) {
  return withTransaction(async (client) => {
    await query("SET LOCAL jit = off", [], client);
    return query<T>(text, params, client);
  });
}

export type SummaryByEmployee = Map<string, BehaviorSummary>;

/** Dấu hiệu theo từng người, cho kỳ đang xem và kỳ trước, trong một truy vấn. */
export async function getSignalSummaries(
  range: BehaviorRange,
  settings: BehaviorSettings,
): Promise<{ current: SummaryByEmployee; previous: SummaryByEmployee }> {
  const result = await querySignals<SignalCount & { employee_id: string; is_current: boolean }>(
    `SELECT s.employee_id, s.kind, CASE WHEN $7::boolean THEN '' ELSE TO_CHAR(s.day, 'YYYY-MM') END AS month, s.day >= $5::date AS is_current,
            COUNT(*)::int AS count, COALESCE(SUM(s.minutes), 0)::int AS minutes
       FROM (${SIGNALS_SQL}) s
      WHERE s.day >= $5::date OR s.day <= $6::date
      GROUP BY 1, 2, 3, 4`,
    [
      range.previousFrom,
      range.toDate,
      null,
      signalSettingsParam(settings),
      range.fromDate,
      range.previousTo,
      countsAsOneMonth(range),
    ],
  );
  const summarize = (isCurrent: boolean): SummaryByEmployee => {
    const rows = new Map<string, SignalCount[]>();
    for (const row of result.rows) {
      if (row.is_current !== isCurrent) continue;
      const list = rows.get(row.employee_id);
      if (list) list.push(row);
      else rows.set(row.employee_id, [row]);
    }
    return new Map([...rows].map(([id, list]) => [id, summarizeSignals(list, settings)]));
  };
  return { current: summarize(true), previous: summarize(false) };
}

export type SignalEvent = {
  kind: SignalKind;
  day: string;
  minutes: number;
  /** ATTENDANCE: từ giờ chấm công, `request_id` là dòng chấm công của tháng. */
  request_type: "LEAVE" | "OUT_OFFICE" | "ATTENDANCE";
  request_id: string;
};

/** Từng dấu hiệu của một người, mới nhất trước. */
export async function getEmployeeSignals(
  employeeId: string,
  fromDate: string,
  toDate: string,
  settings: BehaviorSettings,
): Promise<SignalEvent[]> {
  const result = await querySignals<SignalEvent>(
    `SELECT s.kind, s.day::text AS day, s.minutes, s.request_type, s.request_id
       FROM (${SIGNALS_SQL}) s
      ORDER BY s.day DESC, s.kind, s.request_id
      LIMIT 5000`,
    [fromDate, toDate, employeeId, signalSettingsParam(settings)],
  );
  return result.rows;
}

/** Kỳ nào đã có giờ chấm công: chưa có thì không thể so "đi muộn không làm đơn" giữa hai kỳ. */
export async function getAttendanceCoverage(
  range: BehaviorRange,
): Promise<{ current: boolean; previous: boolean }> {
  const covered = (from: number) => `EXISTS (SELECT 1 FROM attendance_rows
             WHERE month BETWEEN DATE_TRUNC('month', $${from}::date)::date AND $${from + 1}::date)`;
  const result = await query<{ current: boolean; previous: boolean }>(
    `SELECT ${covered(1)} AS current, ${covered(3)} AS previous`,
    [range.fromDate, range.toDate, range.previousFrom, range.previousTo],
  );
  return result.rows[0];
}

export type EmployeeRecord = {
  employee_id: string;
  /** Ngày tạo tài khoản: trước đó app chưa có dữ liệu của người này. */
  joined_on: string;
  last_signal: string | null;
  /** Các tháng (YYYY-MM) có giờ chấm công. */
  attendance_months: string[];
};

/** Dấu hiệu gần nhất của từng người đang làm việc, tính từ `fromDate`. */
export async function getEmployeeRecords(
  fromDate: string,
  today: string,
  settings: BehaviorSettings,
): Promise<EmployeeRecord[]> {
  const result = await querySignals<EmployeeRecord>(
    `SELECT u.id AS employee_id, (u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS joined_on,
            latest.day::text AS last_signal,
            ARRAY(SELECT DISTINCT TO_CHAR(ar.month, 'YYYY-MM') FROM attendance_rows ar
                   WHERE ar.user_id = u.id AND ar.month BETWEEN $1::date AND $2::date) AS attendance_months
       FROM users u
       LEFT JOIN (SELECT s.employee_id, MAX(s.day) AS day FROM (${SIGNALS_SQL}) s
                   WHERE s.kind <> 'NEAR_DAY_OFF' GROUP BY 1) latest ON latest.employee_id = u.id
      WHERE u.is_active AND u.employment_status = 'ACTIVE'`,
    [fromDate, today, null, signalSettingsParam(settings)],
  );
  return result.rows;
}

export type ApproverStat = {
  approver_id: string;
  full_name: string;
  handled: number;
  rejected: number;
  overdue: number;
  median_hours: number;
};

/** Lọc theo NGƯỜI DUYỆT; `departmentId` có thể là UNASSIGNED_FILTER. */
export type ApproverFilter = { departmentId?: string; employeeId?: string };

/** `$first` là phòng ban, `$first + 1` là người; NULL = không lọc. */
const approverMatches = (alias: string, first: number) => `($${first}::text IS NULL
          OR COALESCE(${alias}.department_id::text, '${UNASSIGNED_FILTER}') = $${first}::text)
        AND ($${first + 1}::uuid IS NULL OR ${alias}.id = $${first + 1}::uuid)`;

/**
 * Tốc độ duyệt. Thời gian chờ của một lượt duyệt tính từ lần gần nhất đơn tới tay người duyệt:
 * lúc tạo/sửa đơn, hoặc lúc cấp trước duyệt xong — để người duyệt cấp 2 không gánh phần chờ của cấp 1.
 */
export async function getApproverStats(
  fromDate: string,
  toDate: string,
  { departmentId, employeeId }: ApproverFilter = {},
): Promise<ApproverStat[]> {
  const result = await query<ApproverStat>(
    `WITH decisions AS (
       SELECT a.approver_id, a.action,
              GREATEST(0, EXTRACT(EPOCH FROM a.created_at - GREATEST(
                r.created_at,
                (SELECT MAX(c.created_at) FROM request_change_history c
                  WHERE c.request_type = a.request_type AND c.request_id = a.request_id
                    AND c.action IN ('CREATED', 'UPDATED', 'REVISED') AND c.created_at < a.created_at),
                (SELECT MAX(p.created_at) FROM approval_history p
                  WHERE p.request_type = a.request_type AND p.request_id = a.request_id
                    AND p.created_at < a.created_at)
              )) / 3600)::float AS wait_hours
         FROM approval_history a
         JOIN LATERAL (
           SELECT created_at FROM leave_requests WHERE a.request_type = 'LEAVE' AND id = a.request_id
           UNION ALL
           SELECT created_at FROM out_office_requests WHERE a.request_type = 'OUT_OFFICE' AND id = a.request_id
         ) r ON TRUE
        WHERE a.action IN ('APPROVED_LEAD', 'APPROVED_DIRECTOR', 'APPROVED_ADMIN', 'REJECTED')
          AND a.created_at >= ($1::date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
          AND a.created_at < ($2::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
     )
     SELECT x.approver_id, u.full_name, COUNT(*)::int AS handled,
            (COUNT(*) FILTER (WHERE x.action = 'REJECTED'))::int AS rejected,
            (COUNT(*) FILTER (WHERE x.wait_hours > $3))::int AS overdue,
            (PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY x.wait_hours))::float AS median_hours
       FROM decisions x JOIN users u ON u.id = x.approver_id
      WHERE ${approverMatches("u", 4)}
      GROUP BY x.approver_id, u.full_name
      ORDER BY median_hours DESC, u.full_name`,
    [fromDate, toDate, OVERDUE_HOURS, departmentId || null, employeeId || null],
  );
  return result.rows;
}

export type OverdueRequest = {
  id: string;
  request_type: "LEAVE" | "OUT_OFFICE";
  employee_name: string;
  /** Người đang giữ đơn; null: nhân viên chưa có quản lý trực tiếp. */
  waiting_for: string | null;
  waiting_since: Date;
};

const OVERDUE_LIST_LIMIT = 20;

/** Đơn đang chờ duyệt quá 24 giờ tính tới lúc này (không theo kỳ), đơn chờ lâu nhất trước. */
export async function getOverdueRequests({
  departmentId,
  employeeId,
}: ApproverFilter = {}): Promise<{ total: number; items: OverdueRequest[] }> {
  const result = await query<OverdueRequest & { total: number }>(
    `SELECT w.id, w.request_type, u.full_name AS employee_name, w.updated_at AS waiting_since,
            CASE WHEN w.status = 'APPROVED_BY_LEAD' THEN 'Giám đốc' ELSE m.full_name END AS waiting_for,
            (COUNT(*) OVER ())::int AS total
       FROM (
         SELECT id, 'LEAVE' AS request_type, employee_id, status, updated_at
           FROM leave_requests WHERE status IN ('PENDING', 'APPROVED_BY_LEAD')
         UNION ALL
         SELECT id, 'OUT_OFFICE', employee_id, status, updated_at
           FROM out_office_requests WHERE status = 'PENDING'
       ) w
       JOIN users u ON u.id = w.employee_id
       LEFT JOIN users m ON m.id = u.manager_id
      WHERE w.updated_at < NOW() - make_interval(hours => $1::int)
        AND (($2::text IS NULL AND $3::uuid IS NULL) OR EXISTS (
          SELECT 1 FROM users holder
           WHERE CASE WHEN w.status = 'APPROVED_BY_LEAD'
                      THEN 'DIRECTOR' = ANY(holder.roles) AND holder.is_active
                      ELSE holder.id = u.manager_id END
             AND ${approverMatches("holder", 2)}))
      ORDER BY w.updated_at
      LIMIT ${OVERDUE_LIST_LIMIT}`,
    [OVERDUE_HOURS, departmentId || null, employeeId || null],
  );
  return { total: result.rows[0]?.total ?? 0, items: result.rows };
}
