/** Các mảnh SELECT/FROM dùng chung cho mọi truy vấn trả về `OutOfficeDetail` (đơn: `oo`, người nộp: `u`). */
import { OUT_OFFICE_TIME_COLUMNS_SQL } from "../time-deviation";

/** Cột có ở mọi danh sách, kể cả các hàng đợi. */
export const OUT_OFFICE_BASE_COLUMNS_SQL = `
      oo.id,
      oo.employee_id,
      u.full_name AS employee_name,
      u.email AS employee_email,
      COALESCE(NULLIF(BTRIM(u.position), ''), u.role) AS employee_role,
      d.name AS department_name,
      t.name AS team_name,
      TO_CHAR(oo.request_date, 'YYYY-MM-DD') AS request_date,
      TO_CHAR(oo.start_time, 'HH24:MI') AS start_time,
      TO_CHAR(oo.end_time, 'HH24:MI') AS end_time,
      oo.estimated_hours::float AS estimated_hours,
      oo.request_kind,
      oo.reason_type,
      oo.reason,
      oo.status,
      oo.approver_id,
      app.full_name AS approver_name,
      oo.rejection_reason,
      oo.created_at,
      oo.updated_at`;

/** Thêm giờ ra, giờ về thực tế và các số liệu lệch giờ. */
export const OUT_OFFICE_TRACKED_COLUMNS_SQL = `${OUT_OFFICE_BASE_COLUMNS_SQL},
      oo.return_document_file_name,
      TO_CHAR(oo.actual_return_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_return_at,
      TO_CHAR(oo.actual_departure_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') AS actual_departure_at,
      ${OUT_OFFICE_TIME_COLUMNS_SQL}`;

export const OUT_OFFICE_FROM_SQL = `FROM out_office_requests oo
    JOIN users u ON oo.employee_id = u.id
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN users app ON oo.approver_id = app.id`;
