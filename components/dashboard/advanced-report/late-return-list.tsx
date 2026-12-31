import Link from "next/link";
import type { HrAdvancedReport } from "@/lib/dashboard/queries";
import { formatIsoDateVN, formatNumber } from "@/lib/date-time";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";
import EmptyState from "@/components/shared/empty-state";
import { buildReportLinks, type ReportFilter } from "./report-links";

/** Các lượt ra ngoài về muộn gần nhất. */
export default function LateReturnList({
  report,
  filter,
}: {
  report: HrAdvancedReport;
  filter: ReportFilter;
}) {
  const links = buildReportLinks(filter);

  if (report.lateOutOfficeDetails.length === 0) {
    return <EmptyState variant="box" title="Không có lượt về muộn trong kỳ." />;
  }
  return (
    <>
      {/* Mobile: dạng thẻ */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {report.lateOutOfficeDetails.map((item) => (
          <li key={item.id} className="py-3">
            <Link
              href={links.lateReturn(item.id)}
              className="flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-800">
                  {item.employeeName}
                </p>
                <p className="text-xs text-slate-500">
                  {item.departmentName} · {formatIsoDateVN(item.requestDate)}
                </p>
                <p className="mt-1 text-xs tabular-nums text-slate-600">
                  Hẹn {item.scheduledEndTime} · Ghi nhận {formatIsoDateVN(item.actualReturnAt)}
                </p>
              </div>
              <p className="shrink-0 whitespace-nowrap text-right text-sm font-black tabular-nums text-rose-700">
                {formatMinutesVN(item.delayMinutes)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Nhân viên</th>
              <th className="px-3 py-2.5">
                <span className="xl:hidden">Ngày / giờ hẹn</span>
                <span className="hidden xl:inline">Ngày</span>
              </th>
              <th className="hidden px-3 py-2.5 xl:table-cell">Khung giờ đăng ký</th>
              <th className="hidden px-3 py-2.5 xl:table-cell">Giờ ra thực tế</th>
              <th className="px-3 py-2.5">
                <span className="xl:hidden">Giờ ghi nhận</span>
                <span className="hidden xl:inline">Giờ ghi nhận về</span>
              </th>
              <th className="hidden px-3 py-2.5 xl:table-cell">Lý do</th>
              <th className="px-3 py-2.5 text-right">Trễ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.lateOutOfficeDetails.map((item) => (
              <tr key={item.id}>
                <td className="px-3 py-3">
                  <Link
                    href={links.lateReturn(item.id)}
                    className="font-semibold text-slate-800 hover:underline"
                  >
                    {item.employeeName}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {item.departmentName}
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-600">
                  <p>{formatIsoDateVN(item.requestDate)}</p>
                  <p className="text-xs text-slate-500 xl:hidden">
                    Hẹn {item.scheduledEndTime}
                  </p>
                </td>
                <td className="hidden whitespace-nowrap px-3 py-3 tabular-nums text-slate-600 xl:table-cell">
                  {item.scheduledStartTime}–{item.scheduledEndTime}
                </td>
                <td className="hidden whitespace-nowrap px-3 py-3 tabular-nums text-slate-600 xl:table-cell">
                  {formatIsoDateVN(item.actualDepartureAt) || "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-600">
                  {formatIsoDateVN(item.actualReturnAt)}
                </td>
                <td
                  className="hidden px-3 py-3 text-slate-600 xl:table-cell"
                  title={item.reason || ""}
                >
                  <div className="max-w-[16rem] break-words line-clamp-2">
                    {item.reason || "—"}
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-right font-black tabular-nums text-rose-700">
                  {formatMinutesVN(item.delayMinutes)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {report.lateOutOfficeReturns > report.lateOutOfficeDetails.length && (
        <div className="mt-3 flex flex-col items-center justify-between gap-2 border-t border-slate-100 pt-3 sm:flex-row">
          <p className="text-xs text-slate-500">
            Đang hiện {formatNumber(report.lateOutOfficeDetails.length)}/
            {formatNumber(report.lateOutOfficeReturns)} lượt về muộn gần
            nhất
          </p>
          <Link
            href={links.lateReturns()}
            className="w-full rounded-lg border border-rose-200 px-4 py-3 mouse:py-2 text-center text-sm font-semibold text-rose-700 transition hover:bg-rose-50 sm:w-auto"
          >
            Xem tất cả ({formatNumber(report.lateOutOfficeReturns)})
          </Link>
        </div>
      )}
    </>
  );
}
