import { normalizeNameSearch } from "@/lib/search/name-search";
import {
  HOLIDAY_SYMBOL,
  hoursOf,
  isClockTime,
  isUnknownSymbol,
  paidLeaveOf,
  symbolOf,
  unpaidLeaveOf,
} from "./cells";
import { isoDateOf, weekdayOf } from "./month";
import type { IssueKind, ParsedRow, ParsedTimesheet, TimesheetIssue, TimesheetTotals } from "./types";

export type Account = { id: string; employee_code: string; full_name: string };

/** Đơn nghỉ đã duyệt. */
export type ApprovedLeave = {
  employee_id: string;
  start_date: string;
  end_date: string;
  start_day_part: string;
  end_day_part: string;
};

export type MatchedRow = ParsedRow & { userId: string | null };

export const FULL_DAY_HOURS = 8;
/** Lệch dưới nửa giờ là do Kế toán làm tròn. */
const TOTAL_TOLERANCE = 0.5;

/** Bỏ dấu và số phân biệt người trùng tên: "Nguyễn Quang Tuấn 85" = "Nguyễn Quang Tuấn". */
const comparableName = (name: string) => normalizeNameSearch(name).replace(/\s*\d+$/, "");

/**
 * Gắn từng dòng với tài khoản theo mã nhân viên. Mã đúng mà tên khác, hoặc mã lặp, thì KHÔNG
 * gắn: thà người đó chưa thấy công còn hơn thấy công của người khác.
 */
export function matchAccounts(
  rows: ParsedRow[],
  accounts: Account[],
): { rows: MatchedRow[]; issues: TimesheetIssue[] } {
  const byCode = new Map(accounts.map((account) => [account.employee_code.trim().toUpperCase(), account]));
  const codeCount = new Map<string, number>();
  for (const { employeeCode } of rows) {
    if (employeeCode) codeCount.set(employeeCode, (codeCount.get(employeeCode) ?? 0) + 1);
  }

  const issues: TimesheetIssue[] = [];
  const matched = rows.map((row): MatchedRow => {
    const reject = (kind: IssueKind, message: string): MatchedRow => {
      issues.push({ kind, employeeCode: row.employeeCode, employeeName: row.employeeName, message });
      return { ...row, userId: null };
    };
    if (!row.employeeCode) return reject("NO_CODE", "Chưa có mã nhân viên trong file.");
    if ((codeCount.get(row.employeeCode) ?? 0) > 1) {
      return reject("DUPLICATE_CODE", `Mã ${row.employeeCode} xuất hiện nhiều lần trong file.`);
    }
    const account = byCode.get(row.employeeCode);
    if (!account) return reject("NO_ACCOUNT", "Chưa có tài khoản mang mã này trên ứng dụng.");
    if (comparableName(account.full_name) !== comparableName(row.employeeName)) {
      return reject("NAME_MISMATCH", `Trên ứng dụng, mã ${row.employeeCode} là ${account.full_name}.`);
    }
    return { ...row, userId: account.id };
  });
  return { rows: matched, issues };
}

/** Các ngày (từ 1) cả công ty nghỉ lễ: ít nhất 1/5 số người ghi NL. */
export function holidayDays(rows: Array<Pick<ParsedRow, "days">>): Set<number> {
  const days = new Set<number>();
  for (let index = 0; index < (rows[0]?.days.length ?? 0); index++) {
    const count = rows.filter((row) => symbolOf(row.days[index][0]) === HOLIDAY_SYMBOL).length;
    if (count * 5 >= rows.length) days.add(index + 1);
  }
  return days;
}

const TOTAL_LABELS: Record<Exclude<keyof TimesheetTotals, "workDays">, string> = {
  dayHours: "Ca ngày",
  dayOvertime: "Tăng ca ngày",
  nightHours: "Ca đêm",
  nightOvertime: "Tăng ca đêm",
  sundayDay: "Chủ nhật ngày",
  sundayNight: "Chủ nhật đêm",
  holidayDay: "Lễ ngày",
  holidayNight: "Lễ đêm",
};
type HourTotals = Record<keyof typeof TOTAL_LABELS, number>;

/** Cộng lại giờ từng ngày theo công thức của Kế toán (Chủ nhật và ngày lễ tách riêng). */
export function sumHours(row: Pick<ParsedRow, "days">, month: string, holidays: Set<number>): HourTotals {
  const sum: HourTotals = {
    dayHours: 0, dayOvertime: 0, nightHours: 0, nightOvertime: 0,
    sundayDay: 0, sundayNight: 0, holidayDay: 0, holidayNight: 0,
  };
  row.days.forEach((cells, index) => {
    const [day, dayOt, night, nightOt] = cells.map(hoursOf);
    if (holidays.has(index + 1)) {
      sum.holidayDay += day + dayOt;
      sum.holidayNight += night + nightOt;
    } else if (weekdayOf(month, index + 1) === 0) {
      sum.sundayDay += day + dayOt;
      sum.sundayNight += night + nightOt;
    } else {
      sum.dayHours += day;
      sum.dayOvertime += dayOt;
      sum.nightHours += night;
      sum.nightOvertime += nightOt;
    }
  });
  return sum;
}

/** Số ngày nghỉ đã duyệt trong ngày `date` (0, 0.5 hoặc 1). */
function approvedLeaveOn(leaves: ApprovedLeave[], date: string): number {
  let total = 0;
  for (const leave of leaves) {
    if (date < leave.start_date || date > leave.end_date) continue;
    let value = 1;
    if (date === leave.start_date && leave.start_day_part === "AFTERNOON") value -= 0.5;
    if (date === leave.end_date && leave.end_day_part === "MORNING") value -= 0.5;
    total += Math.max(value, 0);
  }
  return Math.min(total, 1);
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const dayList = (days: number[]) => `ngày ${days.join(", ")}`;

/** Các điểm Kế toán nên xem lại trước khi chốt. Chỉ cảnh báo, không tự sửa số liệu. */
export function checkRows(
  sheet: Pick<ParsedTimesheet, "hasTotals">,
  rows: MatchedRow[],
  month: string,
  leaves: ApprovedLeave[],
): TimesheetIssue[] {
  const holidays = holidayDays(rows);
  const leavesByUser = new Map<string, ApprovedLeave[]>();
  for (const leave of leaves) {
    const list = leavesByUser.get(leave.employee_id);
    if (list) list.push(leave);
    else leavesByUser.set(leave.employee_id, [leave]);
  }

  return rows.flatMap((row) => {
    const issues: TimesheetIssue[] = [];
    const add = (kind: IssueKind, message: string) =>
      issues.push({ kind, employeeCode: row.employeeCode, employeeName: row.employeeName, message });
    const daysWhere = (test: (cells: ParsedRow["days"][number], day: number) => boolean) =>
      row.days.flatMap((cells, index) => (test(cells, index + 1) ? [index + 1] : []));

    const unknown = row.days.flatMap((cells, index) =>
      cells.filter(isUnknownSymbol).map((value) => `"${value}" ngày ${index + 1}`),
    );
    if (unknown.length) add("UNKNOWN_SYMBOL", `Ký hiệu lạ: ${unknown.join(", ")}.`);

    if (sheet.hasTotals && row.totals) {
      const clockDays = daysWhere((cells) => cells.some(isClockTime));
      if (clockDays.length) {
        add("CLOCK_TIME", `Còn ghi giờ chấm, chưa quy ra số giờ công: ${dayList(clockDays)}.`);
      }
      const { totals } = row;
      const sum = sumHours(row, month, holidays);
      const wrong = (Object.keys(TOTAL_LABELS) as Array<keyof HourTotals>).filter(
        (key) => Math.abs(sum[key] - totals[key]) >= TOTAL_TOLERANCE,
      );
      if (wrong.length) {
        add(
          "TOTAL_MISMATCH",
          `${wrong.map((key) => `${TOTAL_LABELS[key]}: file ghi ${totals[key]}, cộng từng ngày được ${round2(sum[key])}`).join("; ")}.`,
        );
      }
    }

    if (row.userId) {
      const own = leavesByUser.get(row.userId) ?? [];
      const approved = (day: number) => approvedLeaveOn(own, isoDateOf(month, day));
      const noRequest = daysWhere((cells, day) => paidLeaveOf(cells) > 0 && approved(day) === 0);
      if (noRequest.length) add("LEAVE_MISMATCH", `Ghi nghỉ phép nhưng không có đơn đã duyệt: ${dayList(noRequest)}.`);
      const hasRequest = daysWhere((cells, day) => unpaidLeaveOf(cells) > 0 && approved(day) > 0);
      if (hasRequest.length) add("LEAVE_MISMATCH", `Ghi không phép nhưng có đơn đã duyệt: ${dayList(hasRequest)}.`);
      const worked = daysWhere(
        (cells, day) =>
          weekdayOf(month, day) !== 0 && !holidays.has(day) &&
          approved(day) === 1 && hoursOf(cells[0]) + hoursOf(cells[2]) >= FULL_DAY_HOURS,
      );
      if (worked.length) add("LEAVE_MISMATCH", `Có đơn nghỉ cả ngày đã duyệt nhưng vẫn ghi đủ công: ${dayList(worked)}.`);
    }
    return issues;
  });
}
