import type {
  AttendanceCounts,
  AttendanceReport,
  LeaveReport,
  LeaveReportDay,
} from "./types";

/** Một dòng phòng ban/team trên tab Tổng hợp. */
export interface CombinedGroupRow extends AttendanceCounts {
  id: string | null;
  name: string;
  /** Tên phòng ban (chỉ dùng cho dòng team). */
  subName?: string;
  headcount: number;
  leaveEmployees: number;
  leaveDays: number;
}

export interface CombinedPersonRow extends AttendanceCounts {
  employeeId: string;
  employeeName: string;
  teamName: string;
  departmentName: string;
  leaveDays: number;
  dates: LeaveReportDay[];
  flagged: boolean;
}

export interface CombinedReport {
  departments: CombinedGroupRow[];
  teams: CombinedGroupRow[];
  people: CombinedPersonRow[];
}

export type Headcounts = { teams: Map<string, number>; departments: Map<string, number> };

const emptyCounts = (): AttendanceCounts => ({ outing: 0, late: 0, early: 0, minutes: 0 });

const departmentKey = (id: string | null) => id ?? "none";
const teamKey = (id: string | null, departmentName: string) => id ?? `none:${departmentName}`;

function sortGroups(rows: CombinedGroupRow[]) {
  return rows.sort(
    (a, b) =>
      b.late + b.early - (a.late + a.early) ||
      b.leaveDays - a.leaveDays ||
      b.outing - a.outing ||
      a.name.localeCompare(b.name, "vi"),
  );
}

/** Gộp báo cáo nghỉ phép và ra ngoài theo phòng ban, team và từng người (không truy vấn thêm). */
export function combineReports(
  leave: LeaveReport,
  attendance: AttendanceReport,
  headcounts: Headcounts,
): CombinedReport {
  const departments = new Map<string, CombinedGroupRow>();
  const departmentOf = (id: string | null, name: string) => {
    const key = departmentKey(id);
    let row = departments.get(key);
    if (!row) {
      row = {
        id,
        name,
        headcount: headcounts.departments.get(key) ?? 0,
        leaveEmployees: 0,
        leaveDays: 0,
        ...emptyCounts(),
      };
      departments.set(key, row);
    }
    return row;
  };
  for (const item of leave.departments) {
    const row = departmentOf(item.departmentId, item.departmentName);
    row.leaveEmployees = item.employees;
    row.leaveDays = item.leaveDays;
  }
  for (const item of attendance.departments) {
    Object.assign(departmentOf(item.departmentId, item.departmentName), {
      outing: item.outing,
      late: item.late,
      early: item.early,
      minutes: item.minutes,
    });
  }

  const teams = new Map<string, CombinedGroupRow>();
  const teamOf = (id: string | null, name: string, departmentName: string) => {
    const key = teamKey(id, departmentName);
    let row = teams.get(key);
    if (!row) {
      row = {
        id,
        name,
        subName: departmentName,
        headcount: headcounts.teams.get(key) ?? 0,
        leaveEmployees: 0,
        leaveDays: 0,
        ...emptyCounts(),
      };
      teams.set(key, row);
    }
    return row;
  };
  for (const item of leave.teams) {
    const row = teamOf(item.teamId, item.teamName, item.departmentName);
    row.leaveEmployees = item.employees;
    row.leaveDays = item.leaveDays;
  }
  for (const item of attendance.teams) {
    Object.assign(teamOf(item.teamId, item.teamName, item.departmentName), {
      outing: item.outing,
      late: item.late,
      early: item.early,
      minutes: item.minutes,
    });
  }

  const people = new Map<string, CombinedPersonRow>();
  for (const item of leave.people) {
    people.set(item.employeeId, {
      employeeId: item.employeeId,
      employeeName: item.employeeName,
      teamName: item.teamName,
      departmentName: item.departmentName,
      leaveDays: item.leaveDays,
      dates: item.dates,
      flagged: false,
      ...emptyCounts(),
    });
  }
  for (const item of attendance.people) {
    const row = people.get(item.employeeId) ?? {
      employeeId: item.employeeId,
      employeeName: item.employeeName,
      teamName: item.teamName,
      departmentName: item.departmentName,
      leaveDays: 0,
      dates: [],
      flagged: false,
      ...emptyCounts(),
    };
    Object.assign(row, {
      outing: item.outing,
      late: item.late,
      early: item.early,
      minutes: item.minutes,
      flagged: item.flagged,
    });
    people.set(item.employeeId, row);
  }

  return {
    departments: sortGroups(Array.from(departments.values())),
    teams: sortGroups(Array.from(teams.values())),
    people: Array.from(people.values()).sort(
      (a, b) =>
        b.late + b.early - (a.late + a.early) ||
        b.leaveDays - a.leaveDays ||
        b.outing - a.outing ||
        a.employeeName.localeCompare(b.employeeName, "vi"),
    ),
  };
}
