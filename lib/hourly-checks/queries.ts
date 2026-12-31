import "server-only";
import { cache } from "react";
import { query } from "@/lib/db/pool";
import { PHOTO_NOTICE_VERSION } from "@/lib/photos/rules";
import { getOutings } from "@/lib/timesheet/outings";
import type { DayCells } from "@/lib/timesheet/types";
import type { Session } from "@/lib/timesheet/work-rules";
import { missedHours, shiftOf, type ChecksByHour } from "./rules";

export type TimeSource = "CAMERA" | "EXIF" | "WATERMARK";

export interface HourlyMember {
  user_id: string;
  starts_on: string;
  ends_on: string | null;
  required_hours: number[];
  auto_deduct: boolean;
}

const MEMBER_COLUMNS = `m.user_id, TO_CHAR(m.starts_on, 'YYYY-MM-DD') AS starts_on, TO_CHAR(m.ends_on, 'YYYY-MM-DD') AS ends_on,
  m.required_hours, m.auto_deduct`;
const TODAY = "(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";
const TAKEN_MINUTE = "EXTRACT(MINUTE FROM c.taken_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::int";

/** Cài đặt chấm theo giờ đang có hiệu lực hoặc sắp tới của một người; null nếu không phải chấm. */
export const getOwnHourlyMember = cache(async (userId: string): Promise<HourlyMember | null> => {
  const result = await query<HourlyMember>(
    `SELECT ${MEMBER_COLUMNS} FROM hourly_check_members m
      WHERE m.user_id = $1 AND (m.ends_on IS NULL OR m.ends_on >= ${TODAY})
      ORDER BY m.starts_on LIMIT 1`,
    [userId],
  );
  return result.rows[0] ?? null;
});

/** Người đó có phải chấm theo giờ trong ngày `date` không. */
export async function isHourlyMemberOn(userId: string, date: string): Promise<boolean> {
  const result = await query(
    `SELECT 1 FROM hourly_check_members
      WHERE user_id = $1 AND starts_on <= $2::date AND (ends_on IS NULL OR ends_on >= $2::date)`,
    [userId, date],
  );
  return result.rows.length > 0;
}

export interface HourlyCheck {
  id: string;
  user_id: string;
  work_date: string;
  hour: number;
  minute: number;
  time_source: TimeSource;
  latitude: number | null;
  longitude: number | null;
  accuracy_m: number | null;
  /** false: ảnh đã tự xóa vì quá hạn giữ. */
  has_photo: boolean;
  taken_at: Date;
  created_at: Date;
}

const CHECK_COLUMNS = `c.id, c.user_id, TO_CHAR(c.work_date, 'YYYY-MM-DD') AS work_date, c.hour, ${TAKEN_MINUTE} AS minute,
  c.time_source, c.latitude, c.longitude, c.accuracy_m, c.photo_data IS NOT NULL AS has_photo, c.taken_at, c.created_at`;

/** Các lần chấm trong khoảng ngày, không kèm ảnh. `userId` null: mọi người, nơi gọi phải kiểm tra quyền. */
export async function getHourlyChecks(from: string, to: string, userId: string | null): Promise<HourlyCheck[]> {
  const result = await query<HourlyCheck>(
    `SELECT ${CHECK_COLUMNS}
       FROM hourly_checks c
      WHERE c.work_date BETWEEN $1::date AND $2::date AND ($3::uuid IS NULL OR c.user_id = $3::uuid)
      ORDER BY c.work_date DESC, c.hour`,
    [from, to, userId],
  );
  return result.rows;
}

export type DeletedHourlyCheck = HourlyCheck & { deleted_by_name: string | null; deleted_at: Date };

/** Các lần chấm Admin đã xóa của một ngày: không tính công nữa, giữ lại để đối chiếu. Nơi gọi phải kiểm tra quyền. */
async function getDeletedHourlyChecks(date: string): Promise<DeletedHourlyCheck[]> {
  const result = await query<DeletedHourlyCheck>(
    `SELECT ${CHECK_COLUMNS}, u.full_name AS deleted_by_name, c.deleted_at
       FROM hourly_deleted_checks c LEFT JOIN users u ON u.id = c.deleted_by
      WHERE c.work_date = $1::date
      ORDER BY c.taken_at, c.id`,
    [date],
  );
  return result.rows;
}

/** Ảnh một lần chấm, kể cả lần đã xóa; `photo_data` null khi ảnh đã quá hạn giữ. Nơi gọi phải kiểm tra quyền theo `user_id`. */
export async function getHourlyPhoto(id: string) {
  const result = await query<{ user_id: string; photo_data: Buffer | null; photo_type: string }>(
    `SELECT user_id, photo_data, photo_type FROM hourly_checks WHERE id = $1
     UNION ALL
     SELECT user_id, photo_data, photo_type FROM hourly_deleted_checks WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

export interface HourlyAdjustment {
  user_id: string;
  work_date: string;
  deducted_hours: number;
  note: string;
}

export async function getHourlyAdjustments(from: string, to: string): Promise<HourlyAdjustment[]> {
  const result = await query<HourlyAdjustment>(
    `SELECT user_id, TO_CHAR(work_date, 'YYYY-MM-DD') AS work_date, deducted_hours::float8 AS deducted_hours, note
       FROM hourly_check_adjustments WHERE work_date BETWEEN $1::date AND $2::date`,
    [from, to],
  );
  return result.rows;
}

/** Cài đặt có hiệu lực ít nhất một ngày trong khoảng. */
export async function getHourlyMembersBetween(from: string, to: string): Promise<HourlyMember[]> {
  const result = await query<HourlyMember>(
    `SELECT ${MEMBER_COLUMNS} FROM hourly_check_members m
      WHERE m.starts_on <= $2::date AND (m.ends_on IS NULL OR m.ends_on >= $1::date)`,
    [from, to],
  );
  return result.rows;
}

export type HourlyMemberRow = HourlyMember & {
  full_name: string;
  employee_code: string | null;
  position: string | null;
  /** Đã đồng ý cho dùng ảnh; chưa thì chưa chấm được. */
  has_agreed: boolean;
};

/** Danh sách đang hoặc sắp áp dụng, cho trang cài đặt. */
export async function getHourlyMemberList(): Promise<HourlyMemberRow[]> {
  const result = await query<HourlyMemberRow>(
    `SELECT ${MEMBER_COLUMNS}, u.full_name, u.employee_code, u.position,
            EXISTS (SELECT 1 FROM photo_consents p WHERE p.user_id = m.user_id AND p.notice_version = $1) AS has_agreed
       FROM hourly_check_members m JOIN users u ON u.id = m.user_id
      WHERE m.ends_on IS NULL OR m.ends_on >= ${TODAY}
      ORDER BY u.full_name, u.id, m.starts_on`,
    [PHOTO_NOTICE_VERSION],
  );
  return result.rows;
}

/** Tài khoản đang làm việc, để chọn người áp dụng. */
export async function getActiveEmployees(): Promise<Array<{ id: string; full_name: string }>> {
  const result = await query<{ id: string; full_name: string }>(
    "SELECT id, full_name FROM users WHERE is_active AND employment_status = 'ACTIVE' ORDER BY full_name, id",
  );
  return result.rows;
}

export const checksByHour = (checks: HourlyCheck[]): ChecksByHour => new Map(checks.map(({ hour, minute }) => [hour, minute]));

export interface HourlyDayRow {
  user_id: string;
  full_name: string;
  position: string | null;
  required_hours: number[];
  auto_deduct: boolean;
  checks: HourlyCheck[];
  deletedChecks: DeletedHourlyCheck[];
  /** Giờ vào/ra trong bảng chấm công; null khi chưa đồng bộ hoặc thiếu một lần. */
  shift: Session | null;
  /** Các giờ thiếu; rỗng khi chưa có giờ vào/ra. */
  missed: number[];
  adjustment: HourlyAdjustment | null;
}

/** Mọi người phải chấm trong một ngày, cho Admin kiểm tra. Nơi gọi phải kiểm tra quyền. */
export async function getHourlyDay(date: string): Promise<HourlyDayRow[]> {
  const month = date.slice(0, 7);
  const day = Number(date.slice(8));
  const [people, checks, deletedChecks, adjustments, attendance, outings] = await Promise.all([
    query<Pick<HourlyDayRow, "user_id" | "full_name" | "position" | "required_hours" | "auto_deduct">>(
      `SELECT m.user_id, u.full_name, u.position, m.required_hours, m.auto_deduct
         FROM hourly_check_members m JOIN users u ON u.id = m.user_id
        WHERE m.starts_on <= $1::date AND (m.ends_on IS NULL OR m.ends_on >= $1::date)
        ORDER BY u.full_name, u.id`,
      [date],
    ),
    getHourlyChecks(date, date, null),
    getDeletedHourlyChecks(date),
    getHourlyAdjustments(date, date),
    query<{ user_id: string; cells: DayCells | null }>(
      "SELECT user_id, days->($2::int - 1) AS cells FROM attendance_rows WHERE month = $1::date AND user_id IS NOT NULL",
      [`${month}-01`, day],
    ),
    getOutings(month),
  ]);
  const cellsOf = new Map(attendance.rows.map((row) => [row.user_id, row.cells ?? undefined]));
  return people.rows.map((person) => {
    const own = checks.filter((check) => check.user_id === person.user_id);
    const shift = shiftOf(cellsOf.get(person.user_id));
    return {
      ...person,
      checks: own,
      deletedChecks: deletedChecks.filter((check) => check.user_id === person.user_id),
      shift,
      missed: shift ? missedHours(person.required_hours, checksByHour(own), shift, outings.get(person.user_id)?.get(day)) : [],
      adjustment: adjustments.find((item) => item.user_id === person.user_id) ?? null,
    };
  });
}
