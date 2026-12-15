import { query } from "@/lib/db/pool";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import { IS_LATE_RETURN_SQL } from "@/lib/out-office/time-deviation";
import type { SafeUser } from "@/lib/types/user";
import { bucketKeyOf, buildPeriodBuckets } from "./period";
import {
  LATE_EARLY_FLAG_THRESHOLD,
  type AttendanceReport,
  type AttendanceReportDepartment,
  type AttendanceReportPerson,
  type AttendanceReportTeam,
  type LeaveReport,
  type LeaveReportDepartment,
  type LeaveReportPerson,
  type LeaveReportTeam,
  type ReportFilters,
} from "./types";

const NO_TEAM = "Chưa có team";
const NO_DEPARTMENT = "Chưa phân bổ";

/** Đơn nghỉ được tính: đã duyệt xong (kể cả đang chờ nộp giấy). */
const LEAVE_COUNTED_STATUSES = "('WAITING_FOR_DOC', 'COMPLETED')";
/** Đơn ra ngoài/đi muộn/về sớm được tính: đã duyệt, đã ghi nhận hoặc hoàn tất. */
const OUT_OFFICE_COUNTED_STATUSES = "('APPROVED', 'RECORDED', 'COMPLETED')";

/** Điều kiện phạm vi dữ liệu + phòng ban/team (alias users = `u`). */
function scopeConditions(user: SafeUser, filters: ReportFilters) {
  const scope = buildReportDataScope(user, "u");
  const params: unknown[] = [...scope.params];
  const conditions = [scope.whereSql];
  if (filters.departmentId) {
    params.push(filters.departmentId);
    conditions.push(`u.department_id = $${params.length}::uuid`);
  }
  if (filters.teamId) {
    params.push(filters.teamId);
    conditions.push(`u.team_id = $${params.length}::uuid`);
  }
  return { params, conditions };
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export const departmentKeyOf = (row: { department_id: string | null }) =>
  row.department_id ?? "none";

/** Người chưa có team được gom theo từng phòng ban. */
export function teamKeyOf(row: { team_id: string | null; department_name: string }) {
  return row.team_id ?? `none:${row.department_name}`;
}

// ===================== NGHỈ PHÉP =====================

type LeaveDayRow = {
  request_id: string;
  employee_id: string;
  employee_name: string;
  team_id: string | null;
  team_name: string;
  department_id: string | null;
  department_name: string;
  day: string;
  leave_days: number;
};

/**
 * Báo cáo nghỉ phép. Mỗi đơn được tách thành từng ngày nghỉ thực tế
 * (bỏ Chủ nhật và ngày lễ, nửa ngày = 0,5) rồi chia lại theo `duration_days`
 * để tổng luôn khớp số ngày trên đơn; đơn kéo dài qua 2 kỳ được chia cho cả 2 kỳ.
 */
export async function getLeaveReport(
  user: SafeUser,
  filters: ReportFilters,
): Promise<LeaveReport> {
  const { params, conditions } = scopeConditions(user, filters);
  params.push(filters.fromDate);
  const fromIdx = params.length;
  params.push(filters.toDate);
  const toIdx = params.length;
  const where = conditions.join(" AND ");

  const [dayRows, pending, headcounts] = await Promise.all([
    query<LeaveDayRow>(
      `WITH scoped AS (
         SELECT lr.id, lr.employee_id, lr.start_date, lr.end_date,
                lr.duration_days::float AS duration_days,
                lr.start_day_part, lr.end_day_part,
                u.full_name, u.team_id, u.department_id,
                COALESCE(t.name, '${NO_TEAM}') AS team_name,
                COALESCE(d.name, '${NO_DEPARTMENT}') AS department_name
           FROM leave_requests lr
           JOIN users u ON u.id = lr.employee_id
           LEFT JOIN teams t ON t.id = u.team_id
           LEFT JOIN departments d ON d.id = u.department_id
          WHERE ${where}
            AND lr.status IN ${LEAVE_COUNTED_STATUSES}
            AND lr.start_date <= $${toIdx}::date
            AND lr.end_date >= $${fromIdx}::date
       ),
       days AS (
         SELECT s.*, g.day::date AS day,
                CASE
                  WHEN EXTRACT(ISODOW FROM g.day) = 7
                    OR EXISTS (
                      SELECT 1 FROM holidays h
                       WHERE h.is_active
                         AND g.day::date BETWEEN h.start_date AND h.end_date
                    )
                  THEN 0
                  ELSE 1
                    - CASE WHEN g.day::date = s.start_date AND s.start_day_part = 'AFTERNOON' THEN 0.5 ELSE 0 END
                    - CASE WHEN g.day::date = s.end_date AND s.end_day_part = 'MORNING' THEN 0.5 ELSE 0 END
                END AS weight
           FROM scoped s
          CROSS JOIN LATERAL generate_series(
            s.start_date::timestamp, s.end_date::timestamp, INTERVAL '1 day'
          ) AS g(day)
       ),
       weighted AS (
         SELECT days.*,
                SUM(weight) OVER (PARTITION BY id) AS weight_total,
                COUNT(*) OVER (PARTITION BY id) AS day_count
           FROM days
       )
       SELECT id AS request_id, employee_id, full_name AS employee_name,
              team_id, team_name, department_id, department_name,
              TO_CHAR(day, 'YYYY-MM-DD') AS day,
              (CASE WHEN weight_total > 0
                    THEN duration_days * weight / weight_total
                    ELSE duration_days / day_count END)::float AS leave_days
         FROM weighted
        WHERE day BETWEEN $${fromIdx}::date AND $${toIdx}::date`,
      params,
    ),
    query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
         FROM leave_requests lr
         JOIN users u ON u.id = lr.employee_id
        WHERE ${where}
          AND lr.status IN ('PENDING', 'APPROVED_BY_LEAD')
          AND lr.start_date <= $${toIdx}::date
          AND lr.end_date >= $${fromIdx}::date`,
      params,
    ),
    activeHeadcounts(user, filters),
  ]);

  const rows = dayRows.rows.filter((row) => Number(row.leave_days) > 0);
  const buckets = buildPeriodBuckets(filters.fromDate, filters.toDate, filters.grouping);
  const periodMap = new Map(
    buckets.map((bucket) => [
      bucket.key,
      { ...bucket, leaveDays: 0, employeeSet: new Set<string>(), requestSet: new Set<string>() },
    ]),
  );
  const teamMap = new Map<string, LeaveReportTeam & { employeeSet: Set<string>; requestSet: Set<string> }>();
  const departmentMap = new Map<
    string,
    LeaveReportDepartment & { employeeSet: Set<string>; requestSet: Set<string> }
  >();
  const personMap = new Map<string, LeaveReportPerson & { requestSet: Set<string>; dayMap: Map<string, number> }>();
  const requestSet = new Set<string>();
  const employeeSet = new Set<string>();
  let leaveDays = 0;

  for (const row of rows) {
    const value = Number(row.leave_days);
    leaveDays += value;
    requestSet.add(row.request_id);
    employeeSet.add(row.employee_id);

    const period = periodMap.get(bucketKeyOf(row.day, filters.grouping));
    if (period) {
      period.leaveDays += value;
      period.employeeSet.add(row.employee_id);
      period.requestSet.add(row.request_id);
    }

    const teamKey = teamKeyOf(row);
    let team = teamMap.get(teamKey);
    if (!team) {
      team = {
        teamId: row.team_id,
        teamName: row.team_name,
        departmentName: row.department_name,
        headcount: headcounts.teams.get(teamKey) ?? 0,
        employees: 0,
        requests: 0,
        leaveDays: 0,
        employeeSet: new Set(),
        requestSet: new Set(),
      };
      teamMap.set(teamKey, team);
    }
    team.leaveDays += value;
    team.employeeSet.add(row.employee_id);
    team.requestSet.add(row.request_id);

    const departmentKey = departmentKeyOf(row);
    let department = departmentMap.get(departmentKey);
    if (!department) {
      department = {
        departmentId: row.department_id,
        departmentName: row.department_name,
        headcount: headcounts.departments.get(departmentKey) ?? 0,
        employees: 0,
        requests: 0,
        leaveDays: 0,
        employeeSet: new Set(),
        requestSet: new Set(),
      };
      departmentMap.set(departmentKey, department);
    }
    department.leaveDays += value;
    department.employeeSet.add(row.employee_id);
    department.requestSet.add(row.request_id);

    let person = personMap.get(row.employee_id);
    if (!person) {
      person = {
        employeeId: row.employee_id,
        employeeName: row.employee_name,
        teamName: row.team_name,
        departmentName: row.department_name,
        requests: 0,
        leaveDays: 0,
        dates: [],
        requestSet: new Set(),
        dayMap: new Map(),
      };
      personMap.set(row.employee_id, person);
    }
    person.leaveDays += value;
    person.requestSet.add(row.request_id);
    person.dayMap.set(row.day, (person.dayMap.get(row.day) ?? 0) + value);
  }

  return {
    summary: {
      requests: requestSet.size,
      leaveDays: round1(leaveDays),
      employees: employeeSet.size,
      pendingRequests: Number(pending.rows[0]?.count ?? 0),
    },
    periods: Array.from(periodMap.values()).map(({ employeeSet: e, requestSet: r, ...period }) => ({
      ...period,
      leaveDays: round1(period.leaveDays),
      employees: e.size,
      requests: r.size,
    })),
    departments: Array.from(departmentMap.values())
      .map(({ employeeSet: e, requestSet: r, ...department }) => ({
        ...department,
        leaveDays: round1(department.leaveDays),
        employees: e.size,
        requests: r.size,
      }))
      .sort(
        (a, b) =>
          b.leaveDays - a.leaveDays || a.departmentName.localeCompare(b.departmentName, "vi"),
      ),
    teams: Array.from(teamMap.values())
      .map(({ employeeSet: e, requestSet: r, ...team }) => ({
        ...team,
        leaveDays: round1(team.leaveDays),
        employees: e.size,
        requests: r.size,
      }))
      .sort((a, b) => b.leaveDays - a.leaveDays || a.teamName.localeCompare(b.teamName, "vi")),
    people: Array.from(personMap.values())
      .map(({ requestSet: r, dayMap, ...person }) => ({
        ...person,
        leaveDays: round1(person.leaveDays),
        requests: r.size,
        dates: Array.from(dayMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, days]) => ({ date, days: round1(days) })),
      }))
      .sort((a, b) => b.leaveDays - a.leaveDays || a.employeeName.localeCompare(b.employeeName, "vi")),
  };
}

/** Số nhân sự đang làm việc theo team (`teamKeyOf`) và theo phòng ban (`departmentKeyOf`). */
export async function activeHeadcounts(user: SafeUser, filters: ReportFilters) {
  const { params, conditions } = scopeConditions(user, filters);
  const res = await query<{
    team_id: string | null;
    department_id: string | null;
    department_name: string;
    count: number;
  }>(
    `SELECT u.team_id, u.department_id, COALESCE(d.name, '${NO_DEPARTMENT}') AS department_name,
            COUNT(*)::int AS count
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
      WHERE ${conditions.join(" AND ")}
        AND u.is_active = TRUE
        AND u.employment_status = 'ACTIVE'
      GROUP BY u.team_id, u.department_id, COALESCE(d.name, '${NO_DEPARTMENT}')`,
    params,
  );
  // Một team có thể có người ở phòng ban khác: cộng dồn theo key.
  const teams = new Map<string, number>();
  const departments = new Map<string, number>();
  for (const row of res.rows) {
    const count = Number(row.count);
    teams.set(teamKeyOf(row), (teams.get(teamKeyOf(row)) ?? 0) + count);
    departments.set(departmentKeyOf(row), (departments.get(departmentKeyOf(row)) ?? 0) + count);
  }
  return { teams, departments };
}

// ============ RA NGOÀI · ĐI MUỘN · VỀ SỚM ============

type AttendanceRow = {
  employee_id: string;
  employee_name: string;
  team_id: string | null;
  team_name: string;
  department_id: string | null;
  department_name: string;
  request_date: string;
  request_kind: "OUTING" | "LATE_ARRIVAL" | "EARLY_DEPARTURE";
  reason_type: string;
  minutes: number;
  is_late_return: boolean;
};

function emptyCounts() {
  return { outing: 0, late: 0, early: 0, minutes: 0 };
}

function addRow(target: ReturnType<typeof emptyCounts>, row: AttendanceRow) {
  if (row.request_kind === "LATE_ARRIVAL") target.late += 1;
  else if (row.request_kind === "EARLY_DEPARTURE") target.early += 1;
  else target.outing += 1;
  target.minutes += Number(row.minutes);
}

/** Báo cáo ra ngoài, đi muộn, về sớm theo kỳ, team và từng người. */
export async function getAttendanceReport(
  user: SafeUser,
  filters: ReportFilters,
): Promise<AttendanceReport> {
  const { params, conditions } = scopeConditions(user, filters);
  params.push(filters.fromDate);
  const fromIdx = params.length;
  params.push(filters.toDate);
  const toIdx = params.length;

  const res = await query<AttendanceRow>(
    `SELECT u.id AS employee_id, u.full_name AS employee_name, u.team_id, u.department_id,
            COALESCE(t.name, '${NO_TEAM}') AS team_name,
            COALESCE(d.name, '${NO_DEPARTMENT}') AS department_name,
            TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
            oo.request_kind, oo.reason_type,
            ROUND(oo.estimated_hours * 60)::int AS minutes,
            (oo.request_kind = 'OUTING' AND oo.status = 'COMPLETED'
              AND COALESCE(${IS_LATE_RETURN_SQL}, FALSE)) AS is_late_return
       FROM out_office_requests oo
       JOIN users u ON u.id = oo.employee_id
       LEFT JOIN teams t ON t.id = u.team_id
       LEFT JOIN departments d ON d.id = u.department_id
      WHERE ${conditions.join(" AND ")}
        AND oo.status IN ${OUT_OFFICE_COUNTED_STATUSES}
        AND oo.request_date BETWEEN $${fromIdx}::date AND $${toIdx}::date`,
    params,
  );

  const buckets = buildPeriodBuckets(filters.fromDate, filters.toDate, filters.grouping);
  const periodMap = new Map(
    buckets.map((bucket) => [
      bucket.key,
      { ...bucket, ...emptyCounts(), outingWork: 0, outingPersonal: 0, employeeSet: new Set<string>() },
    ]),
  );
  const teamMap = new Map<string, AttendanceReportTeam & { employeeSet: Set<string> }>();
  const departmentMap = new Map<
    string,
    AttendanceReportDepartment & { employeeSet: Set<string> }
  >();
  const personMap = new Map<string, AttendanceReportPerson & { monthly: Map<string, number> }>();
  const summary = { ...emptyCounts(), outingWork: 0, outingPersonal: 0, lateReturns: 0 };
  const employeeSet = new Set<string>();

  for (const row of res.rows) {
    addRow(summary, row);
    employeeSet.add(row.employee_id);
    if (row.request_kind === "OUTING") {
      if (row.reason_type === "WORK") summary.outingWork += 1;
      else summary.outingPersonal += 1;
    }
    if (row.is_late_return) summary.lateReturns += 1;

    const period = periodMap.get(bucketKeyOf(row.request_date, filters.grouping));
    if (period) {
      addRow(period, row);
      period.employeeSet.add(row.employee_id);
      if (row.request_kind === "OUTING") {
        if (row.reason_type === "WORK") period.outingWork += 1;
        else period.outingPersonal += 1;
      }
    }

    const teamKey = teamKeyOf(row);
    let team = teamMap.get(teamKey);
    if (!team) {
      team = {
        teamId: row.team_id,
        teamName: row.team_name,
        departmentName: row.department_name,
        employees: 0,
        employeeSet: new Set(),
        ...emptyCounts(),
      };
      teamMap.set(teamKey, team);
    }
    addRow(team, row);
    team.employeeSet.add(row.employee_id);

    const departmentKey = departmentKeyOf(row);
    let department = departmentMap.get(departmentKey);
    if (!department) {
      department = {
        departmentId: row.department_id,
        departmentName: row.department_name,
        employees: 0,
        employeeSet: new Set(),
        ...emptyCounts(),
      };
      departmentMap.set(departmentKey, department);
    }
    addRow(department, row);
    department.employeeSet.add(row.employee_id);

    let person = personMap.get(row.employee_id);
    if (!person) {
      person = {
        employeeId: row.employee_id,
        employeeName: row.employee_name,
        teamName: row.team_name,
        departmentName: row.department_name,
        lateReturns: 0,
        flagged: false,
        monthly: new Map(),
        ...emptyCounts(),
      };
      personMap.set(row.employee_id, person);
    }
    addRow(person, row);
    if (row.is_late_return) person.lateReturns += 1;
    if (row.request_kind !== "OUTING") {
      const month = row.request_date.slice(0, 7);
      const count = (person.monthly.get(month) ?? 0) + 1;
      person.monthly.set(month, count);
      if (count >= LATE_EARLY_FLAG_THRESHOLD) person.flagged = true;
    }
  }

  return {
    summary: { ...summary, employees: employeeSet.size },
    periods: Array.from(periodMap.values()).map(({ employeeSet: e, ...period }) => ({
      ...period,
      employees: e.size,
    })),
    departments: Array.from(departmentMap.values())
      .map(({ employeeSet: e, ...department }) => ({ ...department, employees: e.size }))
      .sort(
        (a, b) =>
          b.late + b.early - (a.late + a.early) ||
          b.outing - a.outing ||
          a.departmentName.localeCompare(b.departmentName, "vi"),
      ),
    teams: Array.from(teamMap.values())
      .map(({ employeeSet: e, ...team }) => ({ ...team, employees: e.size }))
      .sort(
        (a, b) =>
          b.late + b.early - (a.late + a.early) ||
          b.outing - a.outing ||
          a.teamName.localeCompare(b.teamName, "vi"),
      ),
    people: Array.from(personMap.values())
      .map(({ monthly: _monthly, ...person }) => person)
      .sort(
        (a, b) =>
          b.late + b.early - (a.late + a.early) ||
          b.outing - a.outing ||
          a.employeeName.localeCompare(b.employeeName, "vi"),
      ),
  };
}
