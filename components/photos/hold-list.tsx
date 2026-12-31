import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import { formatDateVN } from "@/lib/date-time";
import { paginate, type PageRequest } from "@/lib/pagination";
import { getPhotoHoldCandidates, getPhotoHolds } from "@/lib/photos/queries";
import { HoldPhotosForm, ReleasePhotosForm } from "./hold-forms";

/** Những người đang khiếu nại: ảnh quá hạn cũng không tự xóa cho tới khi Admin thôi giữ. */
export default async function PhotoHoldList({ page }: { page: PageRequest }) {
  const [holds, employees] = await Promise.all([getPhotoHolds(), getPhotoHoldCandidates()]);
  const { items, controls } = paginate(holds, page);
  return (
    <>
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <div>
          <h2 className="font-bold text-slate-900">Giữ ảnh khi có khiếu nại</h2>
          <p className="mt-1 text-sm text-slate-600">
            Dùng khi một người khiếu nại về công hoặc lương. Ảnh chấm công và ảnh xác nhận đã về của người đó không tự xóa,
            kể cả khi hết hạn, cho tới khi bạn bấm Thôi giữ. Ảnh đã tự xóa trước đó thì không lấy lại được.
          </p>
        </div>
        <HoldPhotosForm employees={employees} />
      </section>
      {holds.length === 0 ? (
        <EmptyState title="Chưa giữ ảnh của ai" />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <ul className="divide-y divide-slate-200">
            {items.map((hold) => (
              <li key={hold.user_id} className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0 flex-1 basis-52">
                  <h3 className="font-bold text-slate-900">{hold.full_name}</h3>
                  <p className="text-xs text-slate-500">
                    Giữ từ {formatDateVN(hold.created_at)}{hold.created_by_name && ` · ${hold.created_by_name}`}
                  </p>
                  <p className="mt-1 break-words text-sm text-slate-700">{hold.reason}</p>
                </div>
                <ReleasePhotosForm userId={hold.user_id} name={hold.full_name} />
              </li>
            ))}
          </ul>
          <PaginationControls basePath="/timesheet/hourly" params={{ view: "holds" }} {...controls} />
        </section>
      )}
    </>
  );
}
