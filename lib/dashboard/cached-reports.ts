import { unstable_cache } from "next/cache";
import { query } from "@/lib/db/pool";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import { SafeUser } from "@/lib/types/user";
import {
  getScopeReport,
  getHrAdvancedReport,
  getAbsenceTrend,
  canViewAdvancedReport,
  type AbsenceTrendGrouping,
  type DashboardStatusFilters,
} from "@/lib/dashboard/queries";

/** Giữ kết quả tối đa 5 phút (phòng khi đổi phòng ban/team của nhân viên). */
const REPORT_CACHE_SECONDS = 300;

/**
 * "Phiên bản" dữ liệu đơn: trigger của migration 020 tăng số này mỗi khi có đơn được
 * thêm, sửa hoặc xoá, nên chỉ cần đọc 1 dòng theo khoá chính.
 */
async function getRequestDataVersion(): Promise<string> {
  const result = await query<{ version: string }>(
    "SELECT version FROM data_versions WHERE name = 'requests'",
  );
  return result.rows[0]?.version ?? "";
}

/**
 * Báo cáo trang tổng quan (bảng phạm vi, báo cáo chuyên sâu, xu hướng vắng mặt).
 * Kết quả chỉ phụ thuộc phạm vi dữ liệu (`buildReportDataScope`) + bộ lọc, nên
 * khoá cache theo phạm vi: Admin/Giám đốc/Kế toán (toàn công ty) dùng chung,
 * và lần refresh định kỳ không chạy lại ~8 query nặng khi dữ liệu chưa đổi.
 */
export async function getCachedDashboardReports(
  user: SafeUser,
  fromDate: string | undefined,
  toDate: string | undefined,
  grouping: AbsenceTrendGrouping,
  statusFilters: DashboardStatusFilters,
) {
  const scope = buildReportDataScope(user, "u");
  const version = await getRequestDataVersion();
  const load = unstable_cache(
    async () => {
      const [scopeReport, advancedReport, trend] = await Promise.all([
        getScopeReport(user, fromDate, toDate, statusFilters),
        getHrAdvancedReport(user, fromDate, toDate, statusFilters),
        getAbsenceTrend(user, fromDate, toDate, grouping, statusFilters),
      ]);
      return { scopeReport, advancedReport, trend };
    },
    [
      "dashboard-reports",
      version,
      JSON.stringify(scope),
      String(canViewAdvancedReport(user)),
      fromDate ?? "",
      toDate ?? "",
      grouping,
      statusFilters.leaveStatus,
      statusFilters.outOfficeStatus,
    ],
    { revalidate: REPORT_CACHE_SECONDS },
  );
  return load();
}
