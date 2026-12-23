"use client";

import { useEffect, useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  cancelPendingLeaveRequestAction,
  updatePendingLeaveRequestAction,
} from "@/lib/leave/actions";
import DateInput from "@/components/shared/date-input";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

/**
 * - PENDING: đơn mới đang chờ duyệt — sửa hoặc huỷ (xoá) đơn.
 * - REVISE: đơn đã hoàn tất — gửi cập nhật để duyệt lại theo luồng (bất cứ lúc nào).
 * - REVISION_PENDING: bản cập nhật đang chờ duyệt lại — sửa tiếp (nếu còn ở
 *   bước đầu) hoặc huỷ cập nhật để giữ nguyên bản đã duyệt.
 */
export type LeaveEditorMode = "PENDING" | "REVISE" | "REVISION_PENDING";

function SaveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="min-h-11 rounded-lg bg-[#005a3c] px-3 py-2 text-xs font-bold text-white disabled:opacity-50 sm:min-h-0"
    >
      {pending ? "Đang lưu..." : label}
    </button>
  );
}

const COPY: Record<
  LeaveEditorMode,
  { title: string; description: string; save: string; saved: string }
> = {
  PENDING: {
    title: "Chỉnh sửa hoặc hủy đơn",
    description:
      "Chỉ áp dụng khi đơn còn đang chờ duyệt. Chỉnh sửa được lưu vào lịch sử; đơn đã hủy sẽ bị xóa vĩnh viễn.",
    save: "Lưu thay đổi",
    saved: "Đã cập nhật đơn.",
  },
  REVISE: {
    title: "Cập nhật đơn đã duyệt",
    description:
      "Sau khi gửi, đơn sẽ được duyệt lại từ đầu theo đúng luồng. Nếu bản cập nhật bị từ chối, đơn được giữ nguyên như bản đã duyệt.",
    save: "Gửi cập nhật để duyệt lại",
    saved: "Đã gửi cập nhật. Đơn đang chờ duyệt lại.",
  },
  REVISION_PENDING: {
    title: "Bản cập nhật đang chờ duyệt lại",
    description:
      "Bạn có thể sửa tiếp bản cập nhật khi chưa có ai duyệt, hoặc huỷ cập nhật để giữ nguyên bản đã duyệt trước đó.",
    save: "Lưu thay đổi",
    saved: "Đã cập nhật đơn.",
  },
};

export default function PendingLeaveEditor({
  request,
  mode = "PENDING",
  canEdit = true,
}: {
  request: {
    id: string;
    start_date: string;
    end_date: string;
    start_day_part: "MORNING" | "AFTERNOON";
    end_day_part: "MORNING" | "AFTERNOON";
    contact_phone: string | null;
    reason: string | null;
  };
  mode?: LeaveEditorMode;
  /** Bản cập nhật đã qua cấp 1 thì chỉ còn được huỷ cập nhật. */
  canEdit?: boolean;
}) {
  const router = useRouter();
  const copy = COPY[mode];
  const [open, setOpen] = useState(mode !== "REVISE");
  const [editState, editAction] = useActionState(
    updatePendingLeaveRequestAction,
    {},
  );
  const [cancelState, cancelAction] = useActionState(
    cancelPendingLeaveRequestAction,
    {},
  );
  useEffect(() => {
    if (cancelState.success) {
      // Huỷ cập nhật chỉ khôi phục đơn; huỷ đơn mới thì đơn bị xoá hẳn.
      if (cancelState.revisionCancelled) router.refresh();
      else router.replace("/leave");
    } else if (editState.success) router.refresh();
  }, [editState.success, cancelState.success, cancelState.revisionCancelled, router]);

  const isRevisionPending = mode === "REVISION_PENDING";
  const tone = mode === "REVISE"
    ? "border-sky-200 bg-sky-50/60"
    : "border-amber-200 bg-amber-50/60";
  const titleTone = mode === "REVISE" ? "text-sky-950" : "text-amber-950";
  const textTone = mode === "REVISE" ? "text-sky-900" : "text-amber-900";

  return (
    <section className={`rounded-xl border p-4 space-y-3 ${tone}`}>
      <div>
        <h3 className={`text-sm font-bold ${titleTone}`}>{copy.title}</h3>
        <p className={`mt-1 text-xs ${textTone}`}>{copy.description}</p>
      </div>
      {mode === "REVISE" && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 rounded-lg bg-[#005a3c] px-3 py-2 text-xs font-bold text-white sm:min-h-0"
        >
          Cập nhật đơn
        </button>
      )}
      {canEdit && open && (
        <form action={editAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input type="hidden" name="requestId" value={request.id} />
          <label className="text-xs font-semibold text-slate-700">
            Từ ngày
            <DateInput
              required
              name="startDate"
              defaultValue={request.start_date}
              wrapperClassName="mt-1"
              className="block w-full rounded-lg border border-slate-300 bg-white p-2 font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Đến ngày
            <DateInput
              required
              name="endDate"
              defaultValue={request.end_date}
              wrapperClassName="mt-1"
              className="block w-full rounded-lg border border-slate-300 bg-white p-2 font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Bắt đầu nghỉ từ buổi
            <select
              name="startDayPart"
              defaultValue={request.start_day_part}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
            >
              <option value="MORNING">Buổi sáng</option>
              <option value="AFTERNOON">Buổi chiều</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Kết thúc nghỉ vào buổi
            <select
              name="endDayPart"
              defaultValue={request.end_day_part}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
            >
              <option value="MORNING">Buổi sáng</option>
              <option value="AFTERNOON">Buổi chiều</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Số điện thoại liên hệ
            <input
              required
              type="tel"
              name="contactPhone"
              minLength={9}
              maxLength={20}
              inputMode="tel"
              defaultValue={request.contact_phone || ""}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Lý do
            <textarea
              required
              minLength={5}
              maxLength={1000}
              name="reason"
              defaultValue={request.reason || ""}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
            />
          </label>
          {editState.error && (
            <p className="text-xs text-rose-700 sm:col-span-2">
              {editState.error}
            </p>
          )}
          {editState.success && (
            <p className="text-xs text-emerald-700 sm:col-span-2">
              {copy.saved}
            </p>
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <SaveButton label={copy.save} />
            {mode === "REVISE" && (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 sm:min-h-0"
              >
                Đóng
              </button>
            )}
          </div>
        </form>
      )}
      {mode !== "REVISE" && (
        <form action={cancelAction}>
          <input type="hidden" name="requestId" value={request.id} />
          {cancelState.error && (
            <p className="mb-2 text-xs text-rose-700">{cancelState.error}</p>
          )}
          <ConfirmSubmitButton
            className="min-h-11 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-700 sm:min-h-0"
            title={isRevisionPending ? "Huỷ bản cập nhật?" : "Hủy đơn nghỉ phép?"}
            message={
              isRevisionPending
                ? "Bản cập nhật sẽ bị huỷ và đơn trở lại như bản đã duyệt trước đó."
                : "Đơn sẽ bị xóa vĩnh viễn và không thể khôi phục."
            }
            confirmLabel={isRevisionPending ? "Huỷ cập nhật" : "Hủy đơn"}
          >
            {isRevisionPending
              ? "Huỷ cập nhật, giữ bản đã duyệt"
              : "Hủy đơn nghỉ phép"}
          </ConfirmSubmitButton>
        </form>
      )}
    </section>
  );
}
