import { NextResponse, type NextRequest } from "next/server";
import * as XLSX from "xlsx";
import { canManageHr } from "@/lib/auth/admin-account";
import { getCurrentUser } from "@/lib/auth/permissions";
import { getLastTalkDays } from "@/lib/behavior/notes-store";
import { behaviorRange } from "@/lib/behavior/period";
import { getBehaviorEmployees, getSignalSummaries } from "@/lib/behavior/queries";
import { getBehaviorSettings } from "@/lib/behavior/settings-store";
import { LEVEL_DISPLAY, SCORED_SIGNALS, SIGNAL_LABELS } from "@/lib/behavior/signals";
import { NO_SIGNALS, rankStaff } from "@/lib/behavior/staff-list";
import { filterEmployees, parseBehaviorView } from "@/lib/behavior/view";
import { formatIsoDateRangeVN, formatIsoDateVN } from "@/lib/date-time";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Danh sách phần Nhân viên theo bộ lọc trên URL (cùng tham số với trang), không chia trang. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Phiên đăng nhập hết hạn.", { status: 401 });
  if (!canManageHr(user)) return new NextResponse("Chỉ Admin được tải file này.", { status: 403 });

  const today = getVietnamDateOnly();
  const view = parseBehaviorView(Object.fromEntries(request.nextUrl.searchParams), today);
  const range = behaviorRange(view.selection, today);
  const [everyone, settings, lastTalks] = await Promise.all([
    getBehaviorEmployees(),
    getBehaviorSettings(),
    getLastTalkDays(),
  ]);
  const { current, previous } = await getSignalSummaries(range, settings);
  // Loại đang tắt thì bỏ hẳn cột, để số 0 không bị hiểu là "không vi phạm".
  const kinds = SCORED_SIGNALS.filter((kind) => !settings.disabledSignals.includes(kind));

  const columns = [
    "Mã nhân viên",
    "Họ tên",
    "Phòng ban",
    "Mức",
    "Tổng dấu hiệu",
    "Mức kỳ trước",
    "Tổng kỳ trước",
    ...kinds.map((kind) => SIGNAL_LABELS[kind]),
    "Phút về trễ khi ra ngoài",
    "Nghỉ sát Chủ nhật/ngày lễ (tham khảo)",
    "Trao đổi gần nhất",
  ];
  const rows = rankStaff(filterEmployees(everyone, view), current, view.level).map(
    ({ id, employee_code, full_name, department_name, summary }) => {
      const before = previous.get(id) ?? NO_SIGNALS;
      return [
        employee_code ?? "",
        full_name,
        department_name ?? "Chưa phân phòng ban",
        LEVEL_DISPLAY[summary.level].label,
        summary.total,
        LEVEL_DISPLAY[before.level].label,
        before.total,
        ...kinds.map((kind) => summary.counts[kind] ?? 0),
        summary.lateReturnMinutes,
        summary.counts.NEAR_DAY_OFF ?? 0,
        formatIsoDateVN(lastTalks.get(id)),
      ];
    },
  );
  const sheet = XLSX.utils.aoa_to_sheet([
    [`Đánh giá hành vi ${formatIsoDateRangeVN(range.fromDate, range.toDate)}`],
    [`Kỳ trước: ${formatIsoDateRangeVN(range.previousFrom, range.previousTo)}`],
    [],
    columns,
    ...rows,
  ]);
  sheet["!cols"] = columns.map((column, index) => ({
    wch: Math.min(40, Math.max(column.length, ...rows.map((row) => String(row[index]).length)) + 2),
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "Danh gia hanh vi");
  return new NextResponse(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }), {
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="danh-gia-hanh-vi_${range.fromDate}_${range.toDate}.xlsx"`,
    },
  });
}
