import { query } from "@/lib/db/pool";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import { canApproveOutOfficeRequests, canApproveWorkflowRequests, getLedTeamIds, hasRole } from "@/lib/auth/roles";
import { ROLE_LABELS } from "@/lib/auth/role-labels";
import { getPendingLeaveRequestsForApprover } from "@/lib/leave/queries";
import { getPendingOutOfficeRequestsForApprover } from "@/lib/out-office/queries";
import { IS_LATE_RETURN_SQL, OVERTIME_MINUTES_SQL, RETURN_AT_SQL } from "@/lib/out-office/time-deviation";
import { searchInternalKnowledgeBase } from "@/lib/assistant/knowledge-base";
import type { SafeUser } from "@/lib/types/user";

/**
 * Danh mục nguồn dữ liệu CHỈ ĐỌC mà trợ lý AI được tra (tương đương danh mục API GET).
 * - Mỗi nguồn tự áp phạm vi quyền bằng `buildReportDataScope` (dùng chung với Tổng quan/Báo cáo)
 *   hoặc gọi lại hàm truy vấn sẵn có của app → AI không bao giờ thấy nhiều hơn người hỏi được xem.
 * - `allowed(user)` lọc trước khi đưa vào lời dặn: AI không biết đến nguồn người hỏi không được xem.
 * - Không trả số điện thoại, email, ảnh, chữ ký, file đính kèm.
 * Thêm nguồn mới: thêm 1 phần tử vào SOURCES (key, label, desc, fields, params, allowed, run).
 */

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;

export type SourceParams = {
  tu_ngay?: string; // YYYY-MM-DD
  den_ngay?: string; // YYYY-MM-DD
  trang_thai?: StatusFilter;
  loai?: OutOfficeKindFilter;
  nam?: number;
  tu_khoa?: string;
  /** id nhân viên đã được đổi từ tên (tools.ts) và nằm trong phạm vi người hỏi. */
  employeeId?: string;
};

export type SourceResult = { rows: Row[]; truncatedAtSource: boolean; note?: string } | { text: string };

export const STATUS_FILTERS = ["hieu_luc", "cho_duyet", "da_duyet", "cho_nop_giay", "hoan_tat", "tu_choi", "da_huy", "tat_ca"] as const;
export type StatusFilter = (typeof STATUS_FILTERS)[number];
export const OUT_OFFICE_KIND_FILTERS = ["ra_ngoai", "di_muon", "ve_som"] as const;
export type OutOfficeKindFilter = (typeof OUT_OFFICE_KIND_FILTERS)[number];

type ParamName = "tu_ngay" | "den_ngay" | "trang_thai" | "loai" | "nam" | "tu_khoa" | "nhan_vien";

export interface DataSource {
  key: string;
  /** Tên hiển thị cho người dùng ("Đã tra: …"). */
  label: string;
  desc: string;
  /** Các trường của mỗi dòng (để AI biết lọc/nhóm/cộng theo trường nào). */
  fields: string;
  params: ParamName[];
  allowed: (user: SafeUser) => boolean;
  run: (user: SafeUser, params: SourceParams) => Promise<SourceResult>;
}

/** Số dòng tối đa mỗi lần truy vấn (bảo vệ DB); vượt thì gắn cờ cắt bớt. */
const MAX_SOURCE_ROWS = 3000;
const MAX_REASON_LENGTH = 120;

/** Ai đã duyệt/từ chối đơn, theo thứ tự thời gian (bảng approval_history). */
function approversSql(type: "LEAVE" | "OUT_OFFICE", requestColumn: string) {
  return `(SELECT string_agg(
             au.full_name || ' (' || CASE ah.action
               WHEN 'APPROVED_LEAD' THEN 'duyệt cấp quản lý'
               WHEN 'APPROVED_DIRECTOR' THEN 'Giám đốc duyệt'
               WHEN 'APPROVED_ADMIN' THEN 'Admin duyệt'
               ELSE 'từ chối' END
             || ' lúc ' || TO_CHAR(ah.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY') || ')',
             '; ' ORDER BY ah.created_at)
       FROM approval_history ah JOIN users au ON au.id = ah.approver_id
      WHERE ah.request_type = '${type}' AND ah.request_id = ${requestColumn}
        AND ah.action IN ('APPROVED_LEAD', 'APPROVED_DIRECTOR', 'APPROVED_ADMIN', 'REJECTED'))`;
}

export const LEAVE_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ duyệt",
  APPROVED_BY_LEAD: "Chờ Giám đốc duyệt",
  WAITING_FOR_DOC: "Chờ nộp giấy đã ký",
  COMPLETED: "Đã hoàn tất",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
};

const OUT_OFFICE_STATUS_LABELS: Record<string, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  RECORDED: "Đã ghi nhận",
  COMPLETED: "Đã hoàn tất",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
};

const OUT_OFFICE_KIND_LABELS: Record<string, string> = { OUTING: "Ra ngoài", LATE_ARRIVAL: "Đi muộn", EARLY_DEPARTURE: "Về sớm" };
const KIND_CODES: Record<OutOfficeKindFilter, string> = { ra_ngoai: "OUTING", di_muon: "LATE_ARRIVAL", ve_som: "EARLY_DEPARTURE" };
const REASON_TYPE_LABELS: Record<string, string> = { WORK: "Việc công", PERSONAL: "Việc riêng", NOT_APPLICABLE: "" };
const DAY_PART_LABELS: Record<string, string> = { MORNING: "sáng", AFTERNOON: "chiều" };

const LEAVE_STATUS_SETS: Record<StatusFilter, string[] | null> = {
  hieu_luc: ["PENDING", "APPROVED_BY_LEAD", "WAITING_FOR_DOC", "COMPLETED"],
  cho_duyet: ["PENDING", "APPROVED_BY_LEAD"],
  da_duyet: ["WAITING_FOR_DOC", "COMPLETED"],
  cho_nop_giay: ["WAITING_FOR_DOC"],
  hoan_tat: ["COMPLETED"],
  tu_choi: ["REJECTED"],
  da_huy: ["CANCELLED"],
  tat_ca: null,
};

const OUT_OFFICE_STATUS_SETS: Record<StatusFilter, string[] | null> = {
  hieu_luc: ["PENDING", "APPROVED", "RECORDED", "COMPLETED"],
  cho_duyet: ["PENDING"],
  da_duyet: ["APPROVED", "RECORDED", "COMPLETED"],
  cho_nop_giay: [],
  hoan_tat: ["COMPLETED"],
  tu_choi: ["REJECTED"],
  da_huy: ["CANCELLED"],
  tat_ca: null,
};

/* ---------- Mốc ngày (giờ Việt Nam) ---------- */

export function vnToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function monthRange(today: string): [string, string] {
  const [y, m] = today.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-${String(last).padStart(2, "0")}`];
}

/**
 * Khoảng ngày của câu hỏi; thiếu cả hai thì mặc định tháng này.
 * Chỉ có tu_ngay → tới cuối tháng của tu_ngay (model hay gửi "tu_ngay=2026-12-01" cho "tháng 12";
 * trước đây hiểu thành đúng 1 ngày nên đếm ra 0). Chỉ có den_ngay → từ đầu tháng của den_ngay.
 */
export function dateRange(params: Pick<SourceParams, "tu_ngay" | "den_ngay">): [string, string] {
  const from = params.tu_ngay;
  const to = params.den_ngay;
  if (!from && !to) return monthRange(vnToday());
  const a = from || monthRange(to!)[0];
  const b = to || monthRange(from!)[1];
  return a <= b ? [a, b] : [b, a];
}

/* ---------- Phạm vi + bộ lọc chung ---------- */

type Sql = { where: string[]; values: unknown[] };

function scoped(user: SafeUser, alias = "u"): Sql {
  const scope = buildReportDataScope(user, alias);
  return { where: [scope.whereSql], values: [...scope.params] };
}

function push(sql: Sql, value: unknown): string {
  sql.values.push(value);
  return `$${sql.values.length}`;
}

function addEmployee(sql: Sql, params: SourceParams, column = "u.id") {
  if (params.employeeId) sql.where.push(`${column} = ${push(sql, params.employeeId)}::uuid`);
}

function addStatuses(sql: Sql, column: string, set: string[] | null) {
  if (set) sql.where.push(set.length ? `${column} = ANY(${push(sql, set)}::text[])` : "FALSE");
}

const cut = (rows: Row[]) => ({ rows: rows.slice(0, MAX_SOURCE_ROWS), truncatedAtSource: rows.length > MAX_SOURCE_ROWS });

/** Có phạm vi rộng hơn bản thân (để mở các nguồn về người khác). */
export function hasWiderScope(user: SafeUser): boolean {
  return (
    hasRole(user, "ADMIN") ||
    hasRole(user, "DIRECTOR") ||
    hasRole(user, "ACCOUNTANT") ||
    (hasRole(user, "MANAGER") && Boolean(user.department_id)) ||
    getLedTeamIds(user).length > 0
  );
}

/* ---------- Các nguồn ---------- */

const leaveRequests: DataSource = {
  key: "don_nghi_phep",
  label: "Đơn nghỉ phép",
  desc: "Đơn nghỉ phép có khoảng ngày GIAO với [tu_ngay, den_ngay] (mặc định tháng này). Mặc định trang_thai=hieu_luc (không tính bị từ chối/đã hủy). Dùng cho: ai nghỉ hôm nay/tuần này, đơn của tôi, số ngày đã nghỉ, đơn chờ duyệt trong phạm vi.",
  fields: "nhan_vien, phong_ban, team, tu_ngay, den_ngay (DD/MM/YYYY), buoi_bat_dau, buoi_ket_thuc, so_ngay (cả đơn), vuot_ky (true = đơn kéo dài ra ngoài khoảng ngày đã hỏi), trang_thai, nguoi_duyet (ai đã duyệt/từ chối, lúc nào; trống = chưa ai xử lý), ly_do, ngay_gui",
  params: ["tu_ngay", "den_ngay", "trang_thai", "nhan_vien"],
  allowed: () => true,
  async run(user, params) {
    const [from, to] = dateRange(params);
    const sql = scoped(user);
    const f = push(sql, from);
    const t = push(sql, to);
    sql.where.push(`lr.start_date <= ${t}::date AND lr.end_date >= ${f}::date`);
    addStatuses(sql, "lr.status", LEAVE_STATUS_SETS[params.trang_thai ?? "hieu_luc"]);
    addEmployee(sql, params);
    const res = await query<Row & { status: string; sdp: string; edp: string }>(
      `SELECT u.full_name AS nhan_vien,
              COALESCE(d.name, 'Chưa phân bổ') AS phong_ban,
              tm.name AS team,
              TO_CHAR(lr.start_date, 'DD/MM/YYYY') AS tu_ngay,
              TO_CHAR(lr.end_date, 'DD/MM/YYYY') AS den_ngay,
              lr.start_day_part AS sdp, lr.end_day_part AS edp,
              lr.duration_days::float AS so_ngay,
              (lr.start_date < ${f}::date OR lr.end_date > ${t}::date) AS vuot_ky,
              lr.status,
              ${approversSql("LEAVE", "lr.id")} AS nguoi_duyet,
              LEFT(COALESCE(lr.reason, ''), ${MAX_REASON_LENGTH}) AS ly_do,
              TO_CHAR(lr.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY') AS ngay_gui
         FROM leave_requests lr
         JOIN users u ON u.id = lr.employee_id
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN teams tm ON tm.id = u.team_id
        WHERE ${sql.where.join(" AND ")}
        ORDER BY lr.start_date, u.full_name
        LIMIT ${MAX_SOURCE_ROWS + 1}`,
      sql.values,
    );
    return cut(res.rows.map(({ status, sdp, edp, ...row }) => ({
      ...row,
      buoi_bat_dau: DAY_PART_LABELS[sdp] ?? sdp,
      buoi_ket_thuc: DAY_PART_LABELS[edp] ?? edp,
      trang_thai: LEAVE_STATUS_LABELS[status] ?? status,
    })));
  },
};

const outOfficeRequests: DataSource = {
  key: "don_ra_ngoai",
  label: "Đơn ra ngoài/đi muộn/về sớm",
  desc: "Khai báo Đi muộn, đơn Về sớm, đơn Ra ngoài theo ngày làm đơn trong [tu_ngay, den_ngay] (mặc định tháng này). loai lọc 1 loại. Mặc định trang_thai=hieu_luc. Có số phút tăng ca và cờ về muộn của đơn ra ngoài đã hoàn tất.",
  fields: "ngay (DD/MM/YYYY), nhan_vien, phong_ban, team, loai (Ra ngoài/Đi muộn/Về sớm), muc_dich (Việc công/Việc riêng), gio_dang_ky, gio_ra_thuc_te, gio_ve_thuc_te, so_gio_dang_ky, phut_tang_ca, ve_muon (true/false), trang_thai, nguoi_duyet (ai đã duyệt/từ chối, lúc nào; trống = chưa ai xử lý; Đi muộn không cần duyệt), ly_do",
  params: ["tu_ngay", "den_ngay", "loai", "trang_thai", "nhan_vien"],
  allowed: () => true,
  async run(user, params) {
    const [from, to] = dateRange(params);
    const sql = scoped(user);
    sql.where.push(`oo.request_date BETWEEN ${push(sql, from)}::date AND ${push(sql, to)}::date`);
    addStatuses(sql, "oo.status", OUT_OFFICE_STATUS_SETS[params.trang_thai ?? "hieu_luc"]);
    if (params.loai) sql.where.push(`oo.request_kind = ${push(sql, KIND_CODES[params.loai])}`);
    addEmployee(sql, params);
    const res = await query<Row & { kind: string; status: string; reason_type: string; completed: boolean }>(
      `SELECT TO_CHAR(oo.request_date, 'DD/MM/YYYY') AS ngay,
              u.full_name AS nhan_vien,
              COALESCE(d.name, 'Chưa phân bổ') AS phong_ban,
              tm.name AS team,
              oo.request_kind AS kind,
              oo.reason_type,
              TO_CHAR(oo.start_time, 'HH24:MI') || '-' || TO_CHAR(oo.end_time, 'HH24:MI') AS gio_dang_ky,
              TO_CHAR(oo.actual_departure_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI') AS gio_ra_thuc_te,
              TO_CHAR(${RETURN_AT_SQL} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI') AS gio_ve_thuc_te,
              oo.estimated_hours::float AS so_gio_dang_ky,
              (oo.status = 'COMPLETED' AND oo.request_kind = 'OUTING' AND oo.actual_return_at IS NOT NULL) AS completed,
              COALESCE(${OVERTIME_MINUTES_SQL}, 0)::int AS phut_tang_ca,
              COALESCE(${IS_LATE_RETURN_SQL}, FALSE) AS ve_muon,
              oo.status,
              ${approversSql("OUT_OFFICE", "oo.id")} AS nguoi_duyet,
              LEFT(COALESCE(oo.reason, ''), ${MAX_REASON_LENGTH}) AS ly_do
         FROM out_office_requests oo
         JOIN users u ON u.id = oo.employee_id
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN teams tm ON tm.id = u.team_id
        WHERE ${sql.where.join(" AND ")}
        ORDER BY oo.request_date, oo.start_time, u.full_name
        LIMIT ${MAX_SOURCE_ROWS + 1}`,
      sql.values,
    );
    return cut(res.rows.map(({ kind, status, reason_type, completed, phut_tang_ca, ve_muon, ...row }) => ({
      ...row,
      loai: OUT_OFFICE_KIND_LABELS[kind] ?? kind,
      muc_dich: REASON_TYPE_LABELS[reason_type] ?? reason_type,
      // Tăng ca/về muộn chỉ tính cho đơn ra ngoài đã hoàn tất có giờ về.
      phut_tang_ca: completed ? phut_tang_ca : 0,
      ve_muon: completed ? ve_muon : false,
      trang_thai: OUT_OFFICE_STATUS_LABELS[status] ?? status,
    })));
  },
};

const leaveBalance: DataSource = {
  key: "so_du_phep",
  label: "Số ngày phép",
  desc: "Số ngày phép được hưởng, đã dùng/giữ chỗ và còn lại trong năm (mặc định năm nay) của từng người trong phạm vi. Đã dùng gồm cả đơn đang chờ duyệt; chỉ cộng đơn nằm trọn trong năm. Hỏi phép của chính mình thì nhan_vien=\"tôi\".",
  fields: "nhan_vien, phong_ban, nam, phep_duoc_huong (null = chưa thiết lập), da_dung_hoac_giu_cho, con_lai",
  params: ["nam", "nhan_vien"],
  allowed: () => true,
  async run(user, params) {
    const year = params.nam ?? Number(vnToday().slice(0, 4));
    const sql = scoped(user);
    sql.where.push("u.is_active AND u.employment_status = 'ACTIVE'");
    addEmployee(sql, params);
    const y = push(sql, year);
    const res = await query<Row & { entitled: number | null; used: number }>(
      `SELECT u.full_name AS nhan_vien,
              COALESCE(d.name, 'Chưa phân bổ') AS phong_ban,
              ${y}::int AS nam,
              le.entitled_days::float AS entitled,
              COALESCE((
                SELECT SUM(lr.duration_days) FROM leave_requests lr
                 WHERE lr.employee_id = u.id
                   AND lr.status IN ('PENDING', 'APPROVED_BY_LEAD', 'WAITING_FOR_DOC', 'COMPLETED')
                   AND lr.start_date >= make_date(${y}::int, 1, 1)
                   AND lr.end_date < make_date(${y}::int + 1, 1, 1)
              ), 0)::float AS used
         FROM users u
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN leave_entitlements le ON le.user_id = u.id AND le.leave_year = ${y}::int
        WHERE ${sql.where.join(" AND ")}
        ORDER BY u.full_name
        LIMIT ${MAX_SOURCE_ROWS + 1}`,
      sql.values,
    );
    return cut(res.rows.map(({ entitled, used, ...row }) => ({
      ...row,
      phep_duoc_huong: entitled,
      da_dung_hoac_giu_cho: Number(Number(used).toFixed(1)),
      con_lai: entitled === null ? null : Number((Number(entitled) - Number(used)).toFixed(1)),
    })));
  },
};

const myApprovalQueue: DataSource = {
  key: "cho_toi_duyet",
  label: "Đơn chờ tôi duyệt",
  desc: "Các đơn nghỉ phép và đơn ra ngoài/về sớm ĐANG CHỜ CHÍNH NGƯỜI HỎI duyệt (đúng hàng đợi trong app).",
  fields: "loai_don (Nghỉ phép/Ra ngoài/Về sớm), nhan_vien, phong_ban, thoi_gian, so_ngay_hoac_gio, trang_thai, ly_do, ngay_gui",
  params: ["nhan_vien"],
  allowed: (user) => canApproveWorkflowRequests(user) || canApproveOutOfficeRequests(user),
  async run(user, params) {
    const [leaves, outs] = await Promise.all([
      canApproveWorkflowRequests(user) ? getPendingLeaveRequestsForApprover(user, undefined, params.employeeId) : Promise.resolve([]),
      canApproveOutOfficeRequests(user) ? getPendingOutOfficeRequestsForApprover(user, undefined, params.employeeId) : Promise.resolve([]),
    ]);
    const dmy = (iso: string) => iso.split("-").reverse().join("/");
    const sent = (value: unknown) =>
      new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value as string));
    const rows: Row[] = [
      ...leaves.map((item) => ({
        loai_don: "Nghỉ phép",
        nhan_vien: item.employee_name,
        phong_ban: item.department_name ?? "Chưa phân bổ",
        thoi_gian: `${dmy(item.start_date)} - ${dmy(item.end_date)}`,
        so_ngay_hoac_gio: `${item.duration_days} ngày`,
        trang_thai: LEAVE_STATUS_LABELS[item.status] ?? item.status,
        ly_do: (item.reason ?? "").slice(0, MAX_REASON_LENGTH),
        ngay_gui: sent(item.created_at),
      })),
      ...outs.map((item) => ({
        loai_don: OUT_OFFICE_KIND_LABELS[item.request_kind] ?? item.request_kind,
        nhan_vien: item.employee_name,
        phong_ban: item.department_name ?? "Chưa phân bổ",
        thoi_gian: `${item.start_time}-${item.end_time} ${dmy(item.request_date)}`,
        so_ngay_hoac_gio: `${item.estimated_hours} giờ`,
        trang_thai: OUT_OFFICE_STATUS_LABELS[item.status] ?? item.status,
        ly_do: (item.reason ?? "").slice(0, MAX_REASON_LENGTH),
        ngay_gui: sent(item.created_at),
      })),
    ];
    return cut(rows);
  },
};

const employees: DataSource = {
  key: "nhan_vien",
  label: "Danh sách nhân viên",
  desc: "Nhân viên đang làm việc trong phạm vi người hỏi được xem (để đếm người theo phòng ban/team, tra chức vụ, vai trò).",
  fields: "ho_ten, ma_nv, phong_ban, team, chuc_vu, vai_tro, muc_tang_ca_toi_da_phut",
  params: ["nhan_vien"],
  allowed: hasWiderScope,
  async run(user, params) {
    const sql = scoped(user);
    sql.where.push("u.is_active AND u.employment_status = 'ACTIVE'");
    addEmployee(sql, params);
    const res = await query<Row & { roles: string[] | null; role: string }>(
      `SELECT u.full_name AS ho_ten,
              u.employee_code AS ma_nv,
              COALESCE(d.name, 'Chưa phân bổ') AS phong_ban,
              tm.name AS team,
              NULLIF(BTRIM(u.position), '') AS chuc_vu,
              u.roles, u.role,
              COALESCE(u.overtime_cap_minutes, 60)::int AS muc_tang_ca_toi_da_phut
         FROM users u
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN teams tm ON tm.id = u.team_id
        WHERE ${sql.where.join(" AND ")}
        ORDER BY d.name NULLS LAST, u.full_name
        LIMIT ${MAX_SOURCE_ROWS + 1}`,
      sql.values,
    );
    return cut(res.rows.map(({ roles, role, ...row }) => ({
      ...row,
      vai_tro: (roles?.length ? roles : [role]).map((item) => ROLE_LABELS[item as keyof typeof ROLE_LABELS] ?? item).join(", "),
    })));
  },
};

const holidays: DataSource = {
  key: "ngay_le",
  label: "Ngày lễ",
  desc: "Các ngày nghỉ lễ đang áp dụng trong năm (mặc định năm nay). Ngày lễ và Chủ Nhật không bị trừ phép.",
  fields: "ten, tu_ngay, den_ngay (DD/MM/YYYY)",
  params: ["nam"],
  allowed: () => true,
  async run(_user, params) {
    const year = params.nam ?? Number(vnToday().slice(0, 4));
    const res = await query<Row>(
      `SELECT name AS ten, TO_CHAR(start_date, 'DD/MM/YYYY') AS tu_ngay, TO_CHAR(end_date, 'DD/MM/YYYY') AS den_ngay
         FROM holidays
        WHERE is_active AND start_date <= make_date($1::int, 12, 31) AND end_date >= make_date($1::int, 1, 1)
        ORDER BY start_date`,
      [year],
    );
    return cut(res.rows);
  },
};

const documents: DataSource = {
  key: "tai_lieu",
  label: "Tài liệu hướng dẫn",
  desc: "Tìm trong tài liệu hướng dẫn sử dụng và câu hỏi thường gặp (theo vai trò người hỏi). Dùng cho câu hỏi cách làm, quy trình, quy định, ý nghĩa trạng thái. Bắt buộc có tu_khoa (vài từ khoá nghiệp vụ, vd. \"sửa đơn nghỉ phép đã duyệt\").",
  fields: "đoạn trích tài liệu kèm nguồn",
  params: ["tu_khoa"],
  allowed: () => true,
  async run(user, params) {
    if (!params.tu_khoa?.trim()) return { text: "Thiếu tu_khoa." };
    return { text: await searchInternalKnowledgeBase(params.tu_khoa, user.roles) };
  },
};

export const SOURCES: DataSource[] = [leaveRequests, outOfficeRequests, leaveBalance, myApprovalQueue, employees, holidays, documents];

export const SOURCE_LABEL: Record<string, string> = Object.fromEntries(SOURCES.map((source) => [source.key, source.label]));

/** Nguồn người hỏi được dùng: đúng quyền và không bị Quản trị tắt. */
export function sourcesFor(user: SafeUser, disabled: string[] = []): DataSource[] {
  return SOURCES.filter((source) => source.allowed(user) && !disabled.includes(source.key));
}

/* ---------- Tổng hợp phía máy chủ (AI không tự đếm/cộng) ---------- */

export type FilterOp = "bang" | "khac" | "chua" | "lon_hon" | "nho_hon" | "co_gia_tri" | "trong";
export type Aggregation = {
  loc?: Array<{ truong: string; so_sanh: FilterOp; gia_tri?: string }>;
  nhom_theo?: string[];
  cong?: string[];
  sap_xep?: { truong: string; giam_dan?: boolean };
  gioi_han?: number;
  chi_dem?: boolean;
};

const plain = (value: unknown) =>
  String(value ?? "").toLocaleLowerCase("vi").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").trim();

/** "DD/MM/YYYY" → "YYYYMMDD" để so sánh ngày đúng thứ tự; số giữ nguyên. */
function comparable(value: unknown): number | string {
  if (typeof value === "number") return value;
  const text = String(value ?? "");
  const date = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/) || text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (date) return text.includes("/") ? `${date[3]}${date[2]}${date[1]}` : `${date[1]}${date[2]}${date[3]}`;
  const num = Number(text.replace(",", "."));
  return text !== "" && Number.isFinite(num) ? num : plain(text);
}

function matches(row: Row, filter: NonNullable<Aggregation["loc"]>[number]): boolean {
  const cell = row[filter.truong];
  const target = filter.gia_tri ?? "";
  switch (filter.so_sanh) {
    case "bang": return plain(cell) === plain(target) || (typeof cell === "boolean" && String(cell) === plain(target));
    case "khac": return plain(cell) !== plain(target);
    case "chua": return plain(cell).includes(plain(target));
    case "trong": return target.split(",").map(plain).includes(plain(cell));
    case "co_gia_tri": return cell !== null && cell !== "" && cell !== false && cell !== 0;
    case "lon_hon": return comparable(cell) > comparable(target);
    case "nho_hon": return comparable(cell) < comparable(target);
    default: return true;
  }
}

const round1 = (value: number) => Math.round(value * 10) / 10;

function sums(rows: Row[], fields: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const field of fields) out[`tong_${field}`] = round1(rows.reduce((total, row) => total + (Number(row[field]) || 0), 0));
  return out;
}

function distinctPeople(rows: Row[]): number | undefined {
  const key = rows.length && ("nhan_vien" in rows[0] ? "nhan_vien" : "ho_ten" in rows[0] ? "ho_ten" : null);
  return key ? new Set(rows.map((row) => row[key])).size : undefined;
}

/**
 * AI hay xếp hạng theo tong_<trường> (hoặc chính trường số) mà quên khai báo trong `cong`:
 * trước đây mọi nhóm bằng nhau nên thứ tự trả về vô nghĩa. Tự thêm trường đó vào `cong`.
 */
function withSortTotals(spec: Aggregation | undefined, known: Set<string>): Aggregation | undefined {
  const sortField = spec?.sap_xep?.truong;
  if (!spec || !sortField || !spec.nhom_theo?.length || spec.nhom_theo.includes(sortField)) return spec;
  const field = sortField.replace(/^tong_/, "");
  if (!known.has(field)) return spec;
  return { ...spec, cong: Array.from(new Set([...(spec.cong ?? []), field])), sap_xep: { ...spec.sap_xep!, truong: `tong_${field}` } };
}

/** Cắt còn `limit` dòng nhưng giữ thêm (tối đa 10) dòng đồng hạng với dòng cuối: hỏi "ai nhiều nhất" không bỏ sót người bằng nhau. */
function takeWithTies(rows: Row[], limit: number, field: string): Row[] {
  let end = Math.min(limit, rows.length);
  const last = end ? comparable(rows[end - 1][field]) : null;
  while (end < rows.length && end < limit + 10 && comparable(rows[end][field]) === last) end += 1;
  return rows.slice(0, end);
}

export function aggregate(rows: Row[], spec: Aggregation | undefined): Record<string, unknown> {
  const known = new Set(rows.length ? Object.keys(rows[0]) : []);
  spec = withSortTotals(spec, known);
  const unknown = [
    ...(spec?.loc ?? []).map((item) => item.truong),
    ...(spec?.nhom_theo ?? []),
    ...(spec?.cong ?? []),
  ].filter((field) => rows.length && !known.has(field));
  if (unknown.length) return { _loi: `Không có trường: ${unknown.join(", ")}. Các trường hợp lệ: ${Array.from(known).join(", ")}.` };

  const filtered = (spec?.loc ?? []).reduce((current, filter) => current.filter((row) => matches(row, filter)), rows);
  const people = distinctPeople(filtered);
  const result: Record<string, unknown> = { tong_so_dong: filtered.length };
  if (people !== undefined) result.so_nguoi_khac_nhau = people;
  // Nguồn đơn ra ngoài gồm 3 loại: hỏi "ra ngoài mấy lần" mà quên lọc loai thì vẫn thấy số riêng từng loại.
  const byKind: Record<string, number> = {};
  for (const row of filtered) if (typeof row.loai === "string") byKind[row.loai] = (byKind[row.loai] ?? 0) + 1;
  if (Object.keys(byKind).length > 1) result.so_dong_theo_loai = byKind;
  if (spec?.cong?.length) Object.assign(result, sums(filtered, spec.cong));
  const limit = Math.min(Math.max(spec?.gioi_han ?? 500, 1), 1000);

  if (spec?.nhom_theo?.length) {
    const groups = new Map<string, Row[]>();
    for (const row of filtered) {
      const key = JSON.stringify(spec.nhom_theo.map((field) => row[field] ?? null));
      const list = groups.get(key);
      if (list) list.push(row);
      else groups.set(key, [row]);
    }
    let list: Row[] = Array.from(groups.entries()).map(([key, items]) => {
      const values = JSON.parse(key) as Cell[];
      const group: Row = Object.fromEntries(spec.nhom_theo!.map((field, index) => [field, values[index]]));
      group.so_dong = items.length;
      const groupPeople = distinctPeople(items);
      if (groupPeople !== undefined && !spec.nhom_theo!.includes("nhan_vien")) group.so_nguoi = groupPeople;
      if (spec.cong?.length) Object.assign(group, sums(items, spec.cong));
      return group;
    });
    const sortField = spec.sap_xep?.truong ?? "so_dong";
    const desc = spec.sap_xep ? spec.sap_xep.giam_dan !== false : true;
    if (list.length && !(sortField in list[0])) return { _loi: `Không xếp được theo '${sortField}'. Dùng một trong: ${Object.keys(list[0]).join(", ")}.` };
    list = sortRows(list, sortField, desc);
    const shown = takeWithTies(list, limit, sortField);
    result.so_nhom = list.length;
    result.nhom = shown;
    if (list.length > shown.length) result._cat_bot = true;
    return result;
  }

  if (!spec?.chi_dem) {
    if (spec?.sap_xep && filtered.length && !known.has(spec.sap_xep.truong)) {
      return { _loi: `Không xếp được theo '${spec.sap_xep.truong}'. Các trường hợp lệ: ${Array.from(known).join(", ")}.` };
    }
    const sorted = spec?.sap_xep ? sortRows(filtered, spec.sap_xep.truong, spec.sap_xep.giam_dan !== false) : filtered;
    result.dong = sorted.slice(0, limit);
    if (sorted.length > limit) result._cat_bot = true;
  }
  return result;
}

function sortRows(rows: Row[], field: string, desc: boolean): Row[] {
  return [...rows].sort((a, b) => {
    const x = comparable(a[field]);
    const y = comparable(b[field]);
    if (x === y) return 0;
    return (x > y ? 1 : -1) * (desc ? -1 : 1);
  });
}

/** Kết quả quá dài thì bớt dòng/nhóm từ cuối và gắn _cat_bot để AI biết danh sách chưa đủ. */
export function fitResult(result: Record<string, unknown>, maxChars: number): Record<string, unknown> {
  let json = JSON.stringify(result);
  if (json.length <= maxChars) return result;
  const listKey = Array.isArray(result.dong) ? "dong" : Array.isArray(result.nhom) ? "nhom" : null;
  if (!listKey) return { ...result, _cat_bot: true };
  const list = result[listKey] as unknown[];
  let keep = Math.max(1, Math.floor(list.length * (maxChars / json.length) * 0.9));
  let next: Record<string, unknown> = result;
  while (keep > 0) {
    next = { ...result, [listKey]: list.slice(0, keep), _cat_bot: true, _so_muc_da_gui: keep };
    json = JSON.stringify(next);
    if (json.length <= maxChars) break;
    keep = Math.floor(keep * 0.8);
  }
  return next;
}
