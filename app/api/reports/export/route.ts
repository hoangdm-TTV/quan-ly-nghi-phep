import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/permissions";
import { canViewRequestScope } from "@/lib/auth/roles";
import {
  getScopedLeaveRequests,
  getVisibleLeaveRequests,
} from "@/lib/leave/queries";
import {
  getScopedOutOfficeRequests,
  getVisibleOutOfficeRequests,
} from "@/lib/out-office/queries";
import { getExportRangeError } from "@/lib/reports/export-range";
import * as XLSX from "xlsx";

/** Chặn xuất quá lớn làm treo máy chủ (tạo file Excel giữ toàn bộ trong bộ nhớ). */
const MAX_EXPORT_ROWS = 20_000;
/** Lấy dư 1 dòng để biết kết quả có vượt giới hạn hay không. */
const EXPORT_ROW_LIMIT = { maxRows: MAX_EXPORT_ROWS + 1 };
const TEXT_HEADERS = { "Content-Type": "text/plain; charset=utf-8" };

function csvCell(value: unknown) {
  let text = value == null ? "" : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** "YYYY-MM-DD HH:MI" → "HH:MI". */
function timeOf(value?: string | null) {
  return value ? value.slice(11, 16) : "";
}

/**
 * "YYYY-MM-DD" → "DD/MM/YYYY" dạng chữ. Thêm ký tự tab ở đầu để Excel không tự
 * đổi thành ngày theo định dạng tháng/ngày của máy (12/8 thay vì 8/12).
 */
function textDateVN(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value ?? "";
  const [y, m, d] = value.split("-");
  return `\t${d}/${m}/${y}`;
}

function validDate(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const params = request.nextUrl.searchParams;
  const type = params.get("type");
  if (type !== "leave" && type !== "out-office")
    return new NextResponse("Invalid report type", { status: 400 });
  const status = params.get("status") || undefined;
  const fromDate = validDate(params.get("from"));
  const toDate = validDate(params.get("to"));
  const rangeError = getExportRangeError(fromDate, toDate);
  if (rangeError)
    return new NextResponse(rangeError, { status: 400, headers: TEXT_HEADERS });
  const hasScope = canViewRequestScope(user);
  const uuid = (value: string | null) =>
    value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
      ? value
      : undefined;
  const employeeId = hasScope ? uuid(params.get("employeeId")) : undefined;
  const departmentId = hasScope ? uuid(params.get("departmentId")) : undefined;
  const teamId = hasScope ? uuid(params.get("teamId")) : undefined;
  const columns =
    type === "leave"
      ? [
          "Mã đơn",
          "Nhân viên",
          "Email",
          "Phòng ban",
          "Team",
          "Từ ngày",
          "Đến ngày",
          "Buổi bắt đầu nghỉ",
          "Buổi kết thúc nghỉ",
          "Số ngày",
          "Trạng thái",
          "Lý do",
          "Người duyệt",
          "Lý do từ chối",
        ]
      : [
          "Mã đơn",
          "Nhân viên",
          "Email",
          "Phòng ban",
          "Team",
          "Loại khai báo",
          "Ngày",
          "Từ giờ (ĐK)",
          "Đến giờ (ĐK)",
          "Số giờ (ĐK)",
          "Giờ ra thực tế (Bảo vệ)",
          "Giờ về thực tế",
          "Số giờ thực tế (Kế toán chốt)",
          "Lệch giờ ra (phút, + trễ / - sớm)",
          "Lệch giờ về (phút, + trễ / - sớm)",
          "Tính về muộn (về trễ trước 18:00)",
          "Tăng ca sau 18:00 (phút)",
          "Cảnh báo giờ ảnh Timemark",
          "Mục đích",
          "Trạng thái",
          "Lý do",
          "Người duyệt",
          "Lý do từ chối",
        ];
  let records: unknown[][];
  if (type === "leave") {
    const rows = hasScope
      ? await getScopedLeaveRequests(user, {
          status,
          fromDate,
          toDate,
          employeeId,
          departmentId,
          teamId,
        }, EXPORT_ROW_LIMIT)
      : await getVisibleLeaveRequests(user, status, EXPORT_ROW_LIMIT, {
          fromDate,
          toDate,
        });
    records = rows.map((r) => [
      r.id,
      r.employee_name,
      r.employee_email,
      r.department_name,
      r.team_name,
      textDateVN(r.start_date),
      textDateVN(r.end_date),
      r.start_day_part === "MORNING" ? "Buổi sáng" : "Buổi chiều",
      r.end_day_part === "MORNING" ? "Buổi sáng" : "Buổi chiều",
      r.duration_days,
      r.status,
      r.reason,
      r.approver_name,
      r.rejection_reason,
    ]);
  } else {
    const rows = hasScope
      ? await getScopedOutOfficeRequests(user, {
          status,
          fromDate,
          toDate,
          employeeId,
          departmentId,
          teamId,
        }, EXPORT_ROW_LIMIT)
      : await getVisibleOutOfficeRequests(user, status, EXPORT_ROW_LIMIT, {
          fromDate,
          toDate,
        });
    records = rows.map((r) => [
      r.id,
      r.employee_name,
      r.employee_email,
      r.department_name,
      r.team_name,
      r.request_kind === "LATE_ARRIVAL"
        ? "Đi muộn"
        : r.request_kind === "EARLY_DEPARTURE"
          ? "Về sớm"
          : "Ra ngoài",
      textDateVN(r.request_date),
      r.start_time,
      r.end_time,
      r.estimated_hours,
      timeOf(r.actual_departure_at),
      timeOf(r.effective_return_at ?? r.actual_return_at),
      r.actual_duration_minutes == null
        ? ""
        : Math.round((Number(r.actual_duration_minutes) / 60) * 100) / 100,
      r.departure_delta_minutes ?? "",
      r.request_kind === "OUTING" ? (r.return_delta_minutes ?? "") : "",
      r.request_kind === "OUTING" && r.return_delta_minutes != null
        ? r.return_counted_late
          ? "Có"
          : "Không"
        : "",
      r.request_kind === "OUTING" ? (r.overtime_minutes ?? 0) : "",
      r.return_time_warning ? "Cần xem lại" : "",
      r.request_kind === "OUTING" ? r.reason_type : "",
      r.status,
      r.reason,
      r.approver_name,
      r.rejection_reason,
    ]);
  }
  if (records.length > MAX_EXPORT_ROWS) {
    return new NextResponse(
      `Kết quả vượt giới hạn ${MAX_EXPORT_ROWS} dòng mỗi lần xuất. Hãy thu hẹp khoảng ngày hoặc bộ lọc.`,
      { status: 413, headers: TEXT_HEADERS },
    );
  }
  const baseName = type === "leave" ? "don-nghi-phep" : "don-ra-ngoai";
  const commonHeaders = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (params.get("format") === "xlsx") {
    // Bỏ ký tự tab chống đảo ngày của CSV: xlsx giữ nguyên chuỗi "DD/MM/YYYY".
    const cleaned = records.map((row) =>
      row.map((cell) =>
        typeof cell === "string" && cell.startsWith("\t") ? cell.slice(1) : cell,
      ),
    );
    const sheet = XLSX.utils.aoa_to_sheet([columns, ...cleaned]);
    sheet["!cols"] = columns.map((col, i) => ({
      wch: Math.min(
        50,
        Math.max(
          col.length,
          ...cleaned.map((row) => String(row[i] ?? "").length),
        ) + 2,
      ),
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      sheet,
      type === "leave" ? "Don nghi phep" : "Don ra ngoai",
    );
    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
    return new NextResponse(buffer, {
      headers: {
        ...commonHeaders,
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${baseName}.xlsx"`,
      },
    });
  }
  const csv =
    "\uFEFF" +
    [columns, ...records].map((row) => row.map(csvCell).join(",")).join("\r\n");
  return new NextResponse(csv, {
    headers: {
      ...commonHeaders,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${baseName}.csv"`,
    },
  });
}
