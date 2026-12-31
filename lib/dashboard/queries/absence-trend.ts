import { buildReportDataScope } from "@/lib/auth/data-scope";
import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";
import { defaultStatusFilters, type DashboardStatusFilters } from "./status-filters";

export type AbsenceTrendGrouping = "day" | "week" | "month" | "year";

export interface AbsenceTrendItem {
  period: string;
  fromDate: string;
  toDate: string;
  leaveEmployees: number;
  leaveRequests: number;
  outOfficeEmployees: number;
  outOfficeRequests: number;
}

export async function getAbsenceTrend(
  user: SafeUser,
  fromDate: string | undefined,
  toDate: string | undefined,
  grouping: AbsenceTrendGrouping,
  statusFilters: DashboardStatusFilters = defaultStatusFilters,
): Promise<AbsenceTrendItem[]> {
  const scope = buildReportDataScope(user, "u");
  // Thiếu đầu/cuối kỳ thì lấy ngày sớm/muộn nhất trong phạm vi — tính ngay
  // trong CTE `bounds` của cùng câu query (trước đây là 1 query riêng chạy trước).
  const params: unknown[] = [...scope.params, fromDate ?? null, toDate ?? null];
  const boundsSql = `
      SELECT COALESCE(
               $${scope.params.length + 1}::date,
               LEAST(
                 (SELECT MIN(lr.start_date) FROM leave_requests lr JOIN users u ON u.id = lr.employee_id WHERE ${scope.whereSql}),
                 (SELECT MIN(oo.request_date) FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id WHERE ${scope.whereSql})
               )
             ) AS from_date,
             COALESCE(
               $${scope.params.length + 2}::date,
               GREATEST(
                 (SELECT MAX(lr.end_date) FROM leave_requests lr JOIN users u ON u.id = lr.employee_id WHERE ${scope.whereSql}),
                 (SELECT MAX(oo.request_date) FROM out_office_requests oo JOIN users u ON u.id = oo.employee_id WHERE ${scope.whereSql})
               )
             ) AS to_date`;
  // Không có đơn nào → bounds NULL → generate_series rỗng → trả [] như trước.
  const fromParam = "(SELECT from_date FROM bounds)";
  const toParam = "(SELECT to_date FROM bounds)";
  const leaveStatusCondition =
    statusFilters.leaveStatus === "ALL"
      ? "lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')"
      : (() => {
          params.push(statusFilters.leaveStatus);
          return `lr.status = $${params.length}`;
        })();
  const outOfficeStatusCondition =
    statusFilters.outOfficeStatus === "ALL"
      ? "oo.status IN ('APPROVED', 'COMPLETED')"
      : (() => {
          params.push(statusFilters.outOfficeStatus);
          return `oo.status = $${params.length}`;
        })();
  const bucketSql = {
    day: `
      SELECT periods.period_start::date AS bucket_start,
             GREATEST(periods.period_start::date, ${fromParam}::date) AS period_start,
             LEAST(periods.period_start::date, ${toParam}::date) AS period_end
        FROM generate_series(
          ${fromParam}::date::timestamp,
          ${toParam}::date::timestamp,
          INTERVAL '1 day'
        ) AS periods(period_start)`,
    week: `
      SELECT periods.period_start::date AS bucket_start,
             GREATEST(periods.period_start::date, ${fromParam}::date) AS period_start,
             LEAST(
               (periods.period_start + INTERVAL '1 week' - INTERVAL '1 day')::date,
               ${toParam}::date
             ) AS period_end
        FROM generate_series(
          DATE_TRUNC('week', ${fromParam}::date),
          DATE_TRUNC('week', ${toParam}::date),
          INTERVAL '1 week'
        ) AS periods(period_start)`,
    month: `
      SELECT periods.period_start::date AS bucket_start,
             GREATEST(periods.period_start::date, ${fromParam}::date) AS period_start,
             LEAST(
               (periods.period_start + INTERVAL '1 month' - INTERVAL '1 day')::date,
               ${toParam}::date
             ) AS period_end
        FROM generate_series(
          DATE_TRUNC('month', ${fromParam}::date),
          DATE_TRUNC('month', ${toParam}::date),
          INTERVAL '1 month'
        ) AS periods(period_start)`,
    year: `
      SELECT periods.period_start::date AS bucket_start,
             GREATEST(periods.period_start::date, ${fromParam}::date) AS period_start,
             LEAST(
               (periods.period_start + INTERVAL '1 year' - INTERVAL '1 day')::date,
               ${toParam}::date
             ) AS period_end
        FROM generate_series(
          DATE_TRUNC('year', ${fromParam}::date),
          DATE_TRUNC('year', ${toParam}::date),
          INTERVAL '1 year'
        ) AS periods(period_start)`,
  }[grouping];
  const periodFormat = {
    day: "DD/MM",
    week: "DD/MM",
    month: "MM/YYYY",
    year: "YYYY",
  }[grouping];
  const periodLabelSql =
    grouping === "week"
      ? `CASE
           WHEN DATE_TRUNC('month', b.period_start) = DATE_TRUNC('month', b.period_end)
             THEN TO_CHAR(b.period_start, 'DD') || '-' || TO_CHAR(b.period_end, 'DD/MM')
           ELSE TO_CHAR(b.period_start, 'DD/MM') || '-' || TO_CHAR(b.period_end, 'DD/MM')
         END`
      : grouping === "day"
        ? // Kỳ dài hơn 1 năm thì nhãn ngày kèm năm để khỏi trùng.
          `CASE WHEN ${toParam} - ${fromParam} > 365
             THEN TO_CHAR(b.bucket_start, 'DD/MM/YY')
             ELSE TO_CHAR(b.bucket_start, 'DD/MM')
           END`
        : `TO_CHAR(b.bucket_start, '${periodFormat}')`;

  const result = await query<{
    period: string;
    from_date: string;
    to_date: string;
    leave_employees: number;
    leave_requests: number;
    out_office_employees: number;
    out_office_requests: number;
  }>(
    `WITH bounds AS (${boundsSql}),
     buckets AS (${bucketSql}),
     leave_rows AS (
       SELECT lr.id, lr.employee_id, lr.start_date, lr.end_date
         FROM leave_requests lr
         JOIN users u ON u.id = lr.employee_id
        WHERE ${scope.whereSql}
          AND ${leaveStatusCondition}
          AND lr.end_date >= ${fromParam}::date
          AND lr.start_date <= ${toParam}::date
     ),
     out_office_rows AS (
       SELECT oo.id, oo.employee_id, oo.request_date
         FROM out_office_requests oo
         JOIN users u ON u.id = oo.employee_id
        WHERE ${scope.whereSql}
          AND ${outOfficeStatusCondition}
          AND oo.request_date BETWEEN ${fromParam}::date AND ${toParam}::date
     ),
     leave_stats AS (
       SELECT b.bucket_start,
              COUNT(DISTINCT lr.employee_id)::int AS employees,
              COUNT(DISTINCT lr.id)::int AS requests
         FROM buckets b
         LEFT JOIN leave_rows lr
           ON lr.start_date <= b.period_end
          AND lr.end_date >= b.period_start
        GROUP BY b.bucket_start
     ),
     out_office_stats AS (
       SELECT b.bucket_start,
              COUNT(DISTINCT oo.employee_id)::int AS employees,
              COUNT(DISTINCT oo.id)::int AS requests
         FROM buckets b
         LEFT JOIN out_office_rows oo
           ON oo.request_date BETWEEN b.period_start AND b.period_end
        GROUP BY b.bucket_start
     )
     SELECT ${periodLabelSql} AS period,
            TO_CHAR(b.period_start, 'YYYY-MM-DD') AS from_date,
            TO_CHAR(b.period_end, 'YYYY-MM-DD') AS to_date,
            COALESCE(l.employees, 0)::int AS leave_employees,
            COALESCE(l.requests, 0)::int AS leave_requests,
            COALESCE(o.employees, 0)::int AS out_office_employees,
            COALESCE(o.requests, 0)::int AS out_office_requests
       FROM buckets b
       LEFT JOIN leave_stats l ON l.bucket_start = b.bucket_start
       LEFT JOIN out_office_stats o ON o.bucket_start = b.bucket_start
      ORDER BY b.bucket_start`,
    params,
  );
  return result.rows.map((row) => ({
    period: row.period,
    fromDate: row.from_date,
    toDate: row.to_date,
    leaveEmployees: Number(row.leave_employees),
    leaveRequests: Number(row.leave_requests),
    outOfficeEmployees: Number(row.out_office_employees),
    outOfficeRequests: Number(row.out_office_requests),
  }));
}
