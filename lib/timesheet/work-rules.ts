/** Quy ra giờ công, tăng ca từ giờ chấm vào/ra. Dùng được cả ở server và client. */
import { normalizeNameSearch } from "@/lib/search/name-search";
import { hoursOf, isClockTime, paidLeaveOf, unpaidLeaveOf } from "./cells";
import { sumHours } from "./check";
import type { HourlyDeduction, HourlyDeductions } from "./hourly-sheet";
import { weekdayOf } from "./month";
import type { DayCells, TimesheetTotals } from "./types";

const at = (hour: number, minute = 0) => hour * 60 + minute;

/** Khoảng giờ trong ngày, phút tính từ 0 giờ. */
export type Session = [start: number, end: number];
/** Khung giờ các đơn ra ngoài đã duyệt trong một ngày. */
export interface DayOutings {
  /** Việc công: coi như đang làm việc. */
  work: Session[];
  /** Việc riêng: trừ công. */
  personal: Session[];
}
/** Đơn ra ngoài của một người, theo ngày trong tháng (từ 1). */
export type MonthOutings = Map<number, DayOutings>;
const NO_OUTINGS: DayOutings = { work: [], personal: [] };

/** Mỗi buổi được tối đa 4 giờ công. */
const SESSION_HOURS = 4;
const MORNING: Session = [at(7, 30), at(11, 40)];
const AFTERNOON: Session = [at(13, 15), at(18)];
/** Bảo vệ, tạp vụ: hành chính 7 rưỡi – 17 giờ, nghỉ trưa 1 giờ rưỡi. */
const SERVICE_MORNING: Session = [at(7, 30), at(11, 30)];
const SERVICE_AFTERNOON: Session = [at(13), at(17)];
/** Bảo vệ, tạp vụ phải chấm vào trước 6 rưỡi; trễ thì mỗi nửa giờ trừ nửa giờ công. */
const SERVICE_EARLY_IN = at(6, 30);

/** Lái xe: hạn chấm vào để được tính buổi sáng; nghỉ sáng thì hạn chấm vào của buổi chiều. */
const DRIVER_MORNING_IN = at(6);
const DRIVER_AFTERNOON_IN = at(17);

const MAX_OVERTIME = 1;
/** Lái xe, tạp vụ, bảo vệ. */
const MAX_LONG_OVERTIME = 3;
/** Vào và ra cách nhau dưới 10 phút là chấm lặp, coi như thiếu một lần. */
const MIN_STAY_MINUTES = 10;

export type WorkGroup = "OFFICE" | "DRIVER" | "SERVICE";

export function workGroupOf(section: string): WorkGroup {
  const name = normalizeNameSearch(section);
  if (name.includes("lai xe")) return "DRIVER";
  return name.includes("bao ve") || name.includes("tap vu") ? "SERVICE" : "OFFICE";
}

const minutesOf = (clock: string) => {
  const [hour, minute] = clock.split(":").map(Number);
  return at(hour, minute);
};

/** Chỉ tính đủ từng `step` giờ, phần lẻ bỏ. */
const floorHours = (minutes: number, step: number) => Math.max(0, Math.floor(minutes / 60 / step) * step);

/** Số phút của khoảng [start, end] nằm trong ít nhất một khoảng có mặt. */
function coveredMinutes(present: Session[], [start, end]: Session): number {
  let position = start;
  let total = 0;
  for (const [from, to] of [...present].sort((a, b) => a[0] - b[0])) {
    const reach = Math.min(to, end);
    total += Math.max(0, reach - Math.max(from, position));
    position = Math.max(position, reach);
  }
  return total;
}

/** Bỏ các khoảng `away` ra khỏi các khoảng có mặt. */
const withoutAway = (present: Session[], away: Session[]): Session[] =>
  away.reduce<Session[]>(
    (kept, [from, to]) =>
      kept.flatMap(([start, end]) =>
        ([[start, Math.min(end, from)], [Math.max(start, to), end]] as Session[]).filter(([a, b]) => b > a),
      ),
    present,
  );

/** Có mặt trọn buổi mới đủ 4 giờ; đi muộn, về sớm thì cứ mỗi nửa giờ thiếu (kể cả phần lẻ) trừ nửa giờ. */
function sessionHours(present: Session[], session: Session): number {
  const missing = session[1] - session[0] - coveredMinutes(present, session);
  return Math.max(0, SESSION_HOURS - Math.ceil(missing / 30) * 0.5);
}

export interface WorkedDay {
  hours: number;
  overtime: number;
  /** Giờ công nếu không bị trừ gì (đi muộn, về sớm, việc riêng): mỗi buổi có làm là 4 giờ. */
  full: number;
}

/** Số giờ công của các buổi có làm nếu không bị trừ gì: mỗi buổi 4 giờ. */
const fullHours = (...sessions: number[]) => sessions.filter((hours) => hours > 0).length * SESSION_HOURS;

/** Một ngày đã đọc xong giờ, đơn vị phút tính từ 0 giờ. */
interface Presence {
  /** Các khoảng được tính công: giờ chấm và khung giờ trong đơn. */
  present: Session[];
  /** Khung giờ các đơn ra ngoài việc công. */
  trips: Session[];
  /** Khung giờ các đơn ra ngoài việc riêng. */
  away: Session[];
  /** Lần chấm đầu và cuối; không chấm lần nào thì là Infinity và -Infinity. */
  firstClock: number;
  lastClock: number;
}

/** Bảo vệ, tạp vụ: đi trễ sau 6 rưỡi trừ vào giờ công buổi sáng, không trừ tăng ca. */
function workedInService({ present, trips, firstClock, lastClock }: Presence): WorkedDay {
  const start = Math.min(...present.map(([from]) => from));
  const hasMorning = start < SERVICE_MORNING[1];
  const isOnTrip = trips.some(([from]) => from <= SERVICE_MORNING[0]);
  // Trễ tới 7 rưỡi là hết 1 giờ này; trễ hơn nữa đã bị trừ trong giờ hành chính.
  const late = isOnTrip ? 0 : Math.min(1, Math.max(0, Math.ceil((firstClock - SERVICE_EARLY_IN) / 30) * 0.5));
  const evening = floorHours(lastClock - Math.max(start, SERVICE_AFTERNOON[1]), 1);
  // Làm sáng và ở lại buổi tối thì thêm 1 giờ đầu ngày. Về lúc 17 giờ thì không có tăng ca, như Kế toán vẫn ghi.
  const early = evening > 0 && hasMorning ? 1 : 0;
  const morning = sessionHours(present, SERVICE_MORNING);
  const afternoon = sessionHours(present, SERVICE_AFTERNOON);
  return {
    hours: Math.max(0, morning - late) + afternoon,
    full: fullHours(morning, afternoon),
    overtime: Math.min(MAX_LONG_OVERTIME, evening + early),
  };
}

function workedOn(group: WorkGroup, presence: Presence): WorkedDay {
  const { present, trips, away, firstClock, lastClock } = presence;
  if (group === "DRIVER") {
    // Lái xe làm ca gãy, không có giờ về cố định: chấm vào đúng hạn hoặc đi việc công buổi nào thì tính đủ buổi ấy.
    const morning = firstClock <= DRIVER_MORNING_IN || coveredMinutes(trips, MORNING) > 0;
    // Có làm buổi chiều thì mặc định thêm 3 giờ tăng ca.
    const afternoon =
      (firstClock <= DRIVER_AFTERNOON_IN && lastClock > AFTERNOON[0]) || coveredMinutes(trips, AFTERNOON) > 0;
    // Không xét giờ về nhưng ra ngoài việc riêng trong buổi thì vẫn trừ như mọi người.
    const creditOf = (session: Session) =>
      Math.max(0, SESSION_HOURS - Math.ceil(coveredMinutes(away, session) / 30) * 0.5);
    return {
      hours: (morning ? creditOf(MORNING) : 0) + (afternoon ? creditOf(AFTERNOON) : 0),
      full: fullHours(Number(morning), Number(afternoon)),
      overtime: afternoon ? MAX_LONG_OVERTIME : 0,
    };
  }
  // Tăng ca chỉ theo giờ chấm ra, không theo giờ ghi trong đơn.
  if (group === "SERVICE") return workedInService(presence);
  const start = Math.min(...present.map(([from]) => from));
  const morning = sessionHours(present, MORNING);
  const afternoon = sessionHours(present, AFTERNOON);
  return {
    hours: morning + afternoon,
    full: fullHours(morning, afternoon),
    overtime: Math.min(MAX_OVERTIME, floorHours(lastClock - Math.max(start, AFTERNOON[1]), 0.5)),
  };
}

/**
 * Công của một ngày. Ra ngoài việc công coi như có mặt làm việc, việc riêng thì trừ. Đơn đi muộn, về sớm
 * không cần xét: giờ chấm đã cho thấy phần thiếu.
 * "NONE": không chấm công. "CHECK": có dữ liệu nhưng không quy ra được (thiếu giờ vào hoặc ra mà không có
 * đơn, ca qua đêm, không đủ điều kiện buổi nào, ghi nghỉ mà lại có đơn đi việc công), phải có người xem.
 */
export function workedDay(cells: DayCells, group: WorkGroup, { work: trips, personal: away } = NO_OUTINGS): WorkedDay | "NONE" | "CHECK" {
  if (!cells.some(isClockTime)) {
    if (!trips.length || cells.some((value) => hoursOf(value) > 0)) return "NONE";
    if (cells.some(Boolean)) return "CHECK";
  }
  const clocks = cells.slice(0, 2).filter(isClockTime).map(minutesOf);
  const stay = clocks.length === 2 ? clocks[1] - clocks[0] : 0;
  if (stay <= -MIN_STAY_MINUTES) return "CHECK";
  const hasBothClocks = stay >= MIN_STAY_MINUTES;
  if (!hasBothClocks && !trips.length) return "CHECK";

  let present = trips;
  if (hasBothClocks) present = [...withoutAway([[clocks[0], clocks[1]]], away), ...trips];
  else if (clocks.length) {
    // Chỉ chấm một lần vì đi thẳng từ nhà hoặc không quay về: có mặt từ lần chấm tới đơn (hoặc ngược lại).
    const times = [...clocks, ...trips.flat()];
    present = [...withoutAway([[Math.min(...times), Math.max(...times)]], away), ...trips];
  }
  const worked = workedOn(group, {
    present,
    trips,
    away,
    firstClock: Math.min(...clocks),
    lastClock: Math.max(...clocks),
  });
  if (worked.hours === 0) return "CHECK";
  // Nửa ngày đã ghi nghỉ thì không tính công nữa.
  const leave = Math.min(1, paidLeaveOf(cells) + unpaidLeaveOf(cells));
  const limit = (1 - leave) * 2 * SESSION_HOURS;
  return { ...worked, hours: Math.min(worked.hours, limit), full: Math.min(worked.full, limit) };
}

/**
 * Ngày đầu tiên (từ 1) chưa có đủ dữ liệu. Ngày cuối có giờ chấm mà phần lớn công ty chưa có giờ ra là file
 * được đọc giữa ngày, chưa phải thiếu giờ. `rows` phải là cả công ty.
 */
export function openDayOf(rows: Array<{ days: DayCells[] }>): number {
  const last = Math.max(-1, ...rows.map(({ days }) => days.findLastIndex((cells) => cells.some(isClockTime))));
  const clocked = rows.flatMap(({ days }) => (days[last]?.some(isClockTime) ? [days[last]] : []));
  const finished = clocked.filter((cells) => isClockTime(cells[1])).length;
  return finished * 2 < clocked.length ? last + 1 : last + 2;
}

export interface WorkedMonth {
  /** Cùng dạng với bảng công: [giờ công, tăng ca, ký hiệu...]. */
  days: DayCells[];
  totals: TimesheetTotals;
  /** Các ngày (từ 1) có giờ chấm nhưng chưa tính được. */
  checkDays: number[];
  /** Các ngày (từ 1) không bị trừ công nhờ đơn việc công. */
  tripDays: number[];
  /** Các ngày (từ 1) bị trừ công vì ra ngoài việc riêng. */
  personalDays: number[];
  /** Các ngày (từ 1) bị trừ công vì thiếu lần chấm theo tiếng. */
  hourlyDays: Array<{ day: number; hours: number }>;
}

/**
 * Các ngày để tính giờ nghỉ (chuyên cần): bỏ ngày chưa đủ dữ liệu; ngày cần xem chưa biết đúng sai nên tạm coi
 * là đi làm đủ.
 */
export const knownDays = ({ days, checkDays }: WorkedMonth, openFrom: number): { days: DayCells[] } => ({
  days: days.map((cells, index): DayCells => {
    if (index + 1 >= openFrom) return ["", "", "", ""];
    return checkDays.includes(index + 1) ? [String(2 * SESSION_HOURS), "", "", ""] : cells;
  }),
});

/** Phần đủ để hiện bảng công: tính từ giờ chấm, hoặc lấy số của Kế toán. */
export type MonthHours = Pick<WorkedMonth, "days" | "totals" | "checkDays">;

const hoursIn = (worked: ReturnType<typeof workedDay>) => (typeof worked === "string" ? 0 : worked.hours);

/** Giờ công còn lại sau khi trừ các lần thiếu chấm theo giờ. Phần luật đã trừ rồi thì không trừ lần nữa. */
function afterHourlyDeduction(hours: number, full: number, deduction: HourlyDeduction | undefined): number {
  if (!deduction) return hours;
  // Số trong Google Sheet không cho biết thiếu giờ nào, có thể gồm cả đi muộn: chỉ trừ thêm phần luật chưa trừ.
  const left = deduction.source === "SHEET" ? full - deduction.hours : hours - deduction.hours;
  return Math.max(0, Math.min(hours, left));
}

/**
 * Công tạm tính cả tháng, Chủ nhật và ngày lễ tách riêng như bảng công của Kế toán.
 * `openFrom`: từ ngày này dữ liệu chưa đủ (xem `openDayOf`): thiếu giờ ra không phải là lỗi, đơn chưa tính.
 * `deductions`: giờ bị trừ vì thiếu lần chấm theo tiếng; trừ vào giờ công, không trừ tăng ca.
 */
export function workedMonth(
  row: { section: string; days: DayCells[] },
  month: string,
  holidays: Set<number>,
  {
    openFrom = Infinity,
    outings = new Map(),
    deductions = new Map(),
  }: { openFrom?: number; outings?: MonthOutings; deductions?: HourlyDeductions } = {},
): WorkedMonth {
  const group = workGroupOf(row.section);
  const checkDays: number[] = [];
  const tripDays: number[] = [];
  const personalDays: number[] = [];
  const hourlyDays: WorkedMonth["hourlyDays"] = [];
  const days = row.days.map((cells, index): DayCells => {
    const day = index + 1;
    const outing = (day < openFrom && outings.get(day)) || NO_OUTINGS;
    const worked = workedDay(cells, group, outing);
    const symbols = cells.map((value) => (isClockTime(value) ? "" : value)) as DayCells;
    if (worked === "NONE") return symbols;
    if (worked === "CHECK") {
      if (day < openFrom) checkDays.push(day);
      return symbols;
    }
    if (worked.hours > hoursIn(workedDay(cells, group, { ...outing, work: [] }))) tripDays.push(day);
    const ifStayed = workedDay(cells, group, { ...outing, personal: [] });
    if (worked.hours < hoursIn(ifStayed)) personalDays.push(day);
    const full = typeof ifStayed === "string" ? worked.full : ifStayed.full;
    const hours = afterHourlyDeduction(worked.hours, full, deductions.get(day));
    if (hours < worked.hours) hourlyDays.push({ day, hours: worked.hours - hours });
    // Chủ nhật ngoài lịch làm việc: giờ làm đã là tăng ca riêng của Chủ nhật, không cộng thêm tăng ca.
    const overtime = weekdayOf(month, day) === 0 ? 0 : worked.overtime;
    return [String(hours), overtime ? String(overtime) : "", symbols[2], symbols[3]];
  });
  const sum = sumHours({ days }, month, holidays);
  return {
    days,
    checkDays,
    tripDays,
    personalDays,
    hourlyDays,
    totals: { ...sum, workDays: sum.dayHours / (2 * SESSION_HOURS) },
  };
}
