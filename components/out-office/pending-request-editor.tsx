"use client";

import { useEffect, useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  cancelPendingOutOfficeRequestAction,
  updatePendingOutOfficeRequestAction,
} from "@/lib/out-office/actions";
import type { OutOfficeReasonType } from "@/lib/out-office/workflow";
import DateInput from "@/components/shared/date-input";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";
import { keepFormValues } from "@/components/shared/form-error-alert";
import PendingSubmitButton from "@/components/shared/pending-submit-button";

export default function PendingOutOfficeEditor({
  request,
}: {
  request: {
    id: string;
    request_date: string;
    start_time: string;
    end_time: string;
    request_kind: "OUTING" | "LATE_ARRIVAL" | "EARLY_DEPARTURE";
    reason_type: OutOfficeReasonType;
    reason: string | null;
  };
}) {
  const router = useRouter();
  const [editState, editAction] = useActionState(
    updatePendingOutOfficeRequestAction,
    {},
  );
  const [cancelState, cancelAction] = useActionState(
    cancelPendingOutOfficeRequestAction,
    {},
  );
  useEffect(() => {
    // Đơn đã hủy bị xóa hẳn nên trang chi tiết không còn; quay về danh sách.
    if (cancelState.success) router.replace("/out-office");
    else if (editState.success) router.refresh();
  }, [editState.success, cancelState.success, router]);
  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-amber-950">
          Chỉnh sửa hoặc hủy {request.request_kind === "EARLY_DEPARTURE" ? "đơn về sớm" : "đơn ra ngoài"}
        </h3>
        <p className="mt-1 text-xs text-amber-900">
          Chỉ áp dụng khi đơn còn đang chờ duyệt. Chỉnh sửa được lưu vào lịch
          sử; đơn đã hủy sẽ bị xóa vĩnh viễn.
        </p>
      </div>
      <form action={editAction} ref={keepFormValues} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input type="hidden" name="requestId" value={request.id} />
        <label className="text-xs font-semibold text-slate-700">
          Ngày
          <DateInput
            required
            name="requestDate"
            defaultValue={request.request_date}
            wrapperClassName="mt-1"
            className="block w-full rounded-lg border border-slate-300 bg-white min-h-11 p-2 mouse:min-h-0 font-normal"
          />
        </label>
        {request.request_kind === "OUTING" ? (
          <label className="text-xs font-semibold text-slate-700">
            Mục đích
            <select
              name="reasonType"
              defaultValue={
                request.reason_type === "PERSONAL" ? "PERSONAL" : "WORK"
              }
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white min-h-11 p-2 mouse:min-h-0"
            >
              <option value="WORK">Việc công</option>
              <option value="PERSONAL">Việc riêng</option>
            </select>
          </label>
        ) : null}
        <label className="text-xs font-semibold text-slate-700">
          Từ giờ
          <input
            required
            type="time"
            name="startTime"
            defaultValue={request.start_time}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white min-h-11 p-2 mouse:min-h-0"
          />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          {request.request_kind === "EARLY_DEPARTURE" ? "Giờ kết thúc làm (cố định)" : "Đến giờ"}
          <input
            required
            type="time"
            name="endTime"
            defaultValue={request.end_time}
            disabled={request.request_kind === "EARLY_DEPARTURE"}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white min-h-11 p-2 mouse:min-h-0"
          />
          {request.request_kind === "EARLY_DEPARTURE" && <input type="hidden" name="endTime" value="18:00" />}
        </label>
        <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
          Lý do
          <textarea
            required
            minLength={5}
            maxLength={1000}
            name="reason"
            defaultValue={request.reason || ""}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white min-h-11 p-2 mouse:min-h-0"
          />
        </label>
        {editState.error && (
          <p className="text-xs text-rose-700 sm:col-span-2">
            {editState.error}
          </p>
        )}
        {editState.success && (
          <p className="text-xs text-emerald-700 sm:col-span-2">
            Đã cập nhật đơn.
          </p>
        )}
        <div className="sm:col-span-2">
          <PendingSubmitButton size="sm">Lưu thay đổi</PendingSubmitButton>
        </div>
      </form>
      <form action={cancelAction}>
        <input type="hidden" name="requestId" value={request.id} />
        {cancelState.error && (
          <p className="mb-2 text-xs text-rose-700">{cancelState.error}</p>
        )}
        <ConfirmSubmitButton
          variant="secondary"
          className="border-rose-300 text-rose-700 hover:bg-rose-50"
          title="Hủy đơn ra ngoài?"
          message="Đơn sẽ bị xóa vĩnh viễn và không thể khôi phục."
          confirmLabel="Hủy đơn"
        >
          Hủy đơn ra ngoài
        </ConfirmSubmitButton>
      </form>
    </section>
  );
}
