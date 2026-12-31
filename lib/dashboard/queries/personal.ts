import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";

export interface DashboardStats {
  // Thống kê đơn nghỉ phép cá nhân
  myLeaveTotal: number;
  myLeavePending: number;
  myLeaveApproved: number;
  myLeaveRejected: number;

  // Thống kê đơn ra ngoài cá nhân
  myOutOfficeTotal: number;
  myOutOfficePending: number;
  myOutOfficeActive: number;
  myOutOfficeRecorded: number;
  myOutOfficeCompleted: number;

}

export interface RecentActivityItem {
  id: string;
  type: "LEAVE" | "OUT_OFFICE";
  title: string;
  subtitle: string;
  dateInfo: string;
  status: string;
  createdAt: Date;
  link: string;
}

/**
 * Lấy các chỉ số thống kê thực tế từ PostgreSQL cho người dùng hiện tại
 */
export async function getDashboardStats(
  user: SafeUser,
  fromDate?: string,
  toDate?: string,
): Promise<DashboardStats> {
  const leaveParams: unknown[] = [user.id];
  const leaveConditions = ["employee_id = $1"];
  const outOfficeParams: unknown[] = [user.id];
  const outOfficeConditions = ["employee_id = $1"];
  if (fromDate) {
    leaveParams.push(fromDate);
    leaveConditions.push(`end_date >= $${leaveParams.length}`);
    outOfficeParams.push(fromDate);
    outOfficeConditions.push(`request_date >= $${outOfficeParams.length}`);
  }
  if (toDate) {
    leaveParams.push(toDate);
    leaveConditions.push(`start_date <= $${leaveParams.length}`);
    outOfficeParams.push(toDate);
    outOfficeConditions.push(`request_date <= $${outOfficeParams.length}`);
  }

  // 1. Thống kê đơn nghỉ phép cá nhân
  const leaveStatsQuery = `
    SELECT 
      COUNT(*)::int AS total,
      COUNT(CASE WHEN status IN ('PENDING', 'APPROVED_BY_LEAD') THEN 1 END)::int AS pending,
      COUNT(CASE WHEN status IN ('WAITING_FOR_DOC', 'COMPLETED') THEN 1 END)::int AS approved,
      COUNT(CASE WHEN status = 'REJECTED' THEN 1 END)::int AS rejected
    FROM leave_requests
    WHERE ${leaveConditions.join(" AND ")}
  `;

  // 2. Thống kê đơn ra ngoài cá nhân
  const outOfficeStatsQuery = `
    SELECT 
      COUNT(*)::int AS total,
      COUNT(CASE WHEN status = 'PENDING' THEN 1 END)::int AS pending,
      COUNT(CASE WHEN status = 'APPROVED' THEN 1 END)::int AS active,
      COUNT(CASE WHEN status = 'RECORDED' THEN 1 END)::int AS recorded,
      COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END)::int AS completed
    FROM out_office_requests
    WHERE ${outOfficeConditions.join(" AND ")}
  `;

  const [leaveRes, outOfficeRes] = await Promise.all([
    query(leaveStatsQuery, leaveParams),
    query(outOfficeStatsQuery, outOfficeParams),
  ]);

  const leaveRow = leaveRes.rows[0] || {};
  const outOfficeRow = outOfficeRes.rows[0] || {};

  return {
    myLeaveTotal: leaveRow.total || 0,
    myLeavePending: leaveRow.pending || 0,
    myLeaveApproved: leaveRow.approved || 0,
    myLeaveRejected: leaveRow.rejected || 0,

    myOutOfficeTotal: outOfficeRow.total || 0,
    myOutOfficePending: outOfficeRow.pending || 0,
    myOutOfficeActive: outOfficeRow.active || 0,
    myOutOfficeRecorded: outOfficeRow.recorded || 0,
    myOutOfficeCompleted: outOfficeRow.completed || 0,
  };
}

const RECENT_ACTIVITY_LIMIT = 5;

/**
 * Lấy danh sách hoạt động gần đây của người dùng.
 * Mỗi loại đơn đều lấy đủ số dòng: các đơn mới nhất có thể cùng một loại.
 */
export async function getRecentActivities(
  user: SafeUser,
): Promise<RecentActivityItem[]> {
  const leaveQuery = `
    SELECT 
      id,
      'LEAVE' AS type,
      CONCAT('Nghỉ phép: ', duration_days::float, ' ngày làm việc') AS title,
      COALESCE(reason, 'Nghỉ phép') AS subtitle,
      CONCAT(TO_CHAR(start_date, 'DD/MM/YYYY'), ' → ', TO_CHAR(end_date, 'DD/MM/YYYY')) AS date_info,
      status,
      created_at
    FROM leave_requests
    WHERE employee_id = $1
    ORDER BY created_at DESC
    LIMIT ${RECENT_ACTIVITY_LIMIT}
  `;

  const outOfficeQuery = `
    SELECT 
      id,
      'OUT_OFFICE' AS type,
      CASE request_kind
        WHEN 'LATE_ARRIVAL' THEN 'Đi muộn'
        WHEN 'EARLY_DEPARTURE' THEN 'Về sớm'
        ELSE CONCAT('Ra ngoài (', CASE WHEN reason_type = 'WORK' THEN 'Việc công' ELSE 'Việc riêng' END, '): ', estimated_hours::float, 'h')
      END AS title,
      COALESCE(reason, 'Ra ngoài') AS subtitle,
      CONCAT(TO_CHAR(request_date, 'DD/MM/YYYY'), ' (', TO_CHAR(start_time, 'HH24:MI'), ' - ', TO_CHAR(end_time, 'HH24:MI'), ')') AS date_info,
      status,
      created_at
    FROM out_office_requests
    WHERE employee_id = $1
    ORDER BY created_at DESC
    LIMIT ${RECENT_ACTIVITY_LIMIT}
  `;

  const [leaveRes, outOfficeRes] = await Promise.all([
    query(leaveQuery, [user.id]),
    query(outOfficeQuery, [user.id]),
  ]);

  const combined: RecentActivityItem[] = [
    ...leaveRes.rows.map((r) => ({
      id: r.id,
      type: "LEAVE" as const,
      title: r.title,
      subtitle: r.subtitle,
      dateInfo: r.date_info,
      status: r.status,
      createdAt: r.created_at,
      link: `/leave/${r.id}`,
    })),
    ...outOfficeRes.rows.map((r) => ({
      id: r.id,
      type: "OUT_OFFICE" as const,
      title: r.title,
      subtitle: r.subtitle,
      dateInfo: r.date_info,
      status: r.status,
      createdAt: r.created_at,
      link: `/out-office/${r.id}`,
    })),
  ];

  // Sắp xếp giảm dần theo thời gian tạo
  combined.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return combined.slice(0, RECENT_ACTIVITY_LIMIT);
}
