"use client";

import { useEffect, useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  cancelApprovedEarlyDepartureAction,
  convertEarlyDepartureToOutingAction,
} from "@/lib/out-office/actions";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

type Mode = "idle" | "convert" | "cancel";

const buttonBase =
  "min-h-11 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 sm:min-h-0";

function PendingLabel({ idle, busy }: { idle: string; busy: string }) {
  const { pending } = useFormStatus();
  return <>{pending ? busy : idle}</>;
}

/**
 * Đơn về sớm đã duyệt, Bảo vệ chưa xác nhận rời công ty: người nộp có thể đổi sang
 * đơn ra ngoài (quay về Chờ duyệt, phải duyệt lại) hoặc hủy đơn.
 */
export default function ApprovedEarlyDepartureActions({
  request,
}: {
  request: { id: string; start_time: string; end_time: string };
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("idle");
  const [convertState, convertAction] = useActionState(
    convertEarlyDepartureToOutingAction,
    {},
  );
  const [cancelState, cancelAction] = useActionState(
    cancelApprovedEarlyDepartureAction,
    {},
  );
  useEffect(() => {
    if (convertState.success || cancelState.success) router.refresh();
  }, [convertState.success, cancelState.success, router]);

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-amber-950">
          Thay đổi kế hoạch về sớm
        </h3>
        <p className="mt-1 text-xs text-amber-900">
          Chỉ làm được trước khi Bảo vệ xác nhận bạn rời công ty. Đổi sang đơn
          ra ngoài thì đơn quay về <strong>Chờ duyệt</strong> và phải được duyệt
          lại; sau đó đi như đơn ra ngoài bình thường (Bảo vệ xác nhận lúc ra,
          khi quay lại tải ảnh Timemark hoặc Kế toán xác nhận). Người duyệt,
          Trưởng nhóm và Bảo vệ sẽ nhận thông báo.
        </p>
      </div>

      {mode === "idle" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode("convert")}
            className={`${buttonBase} bg-[#005a3c] text-white`}
          >
            Đổi thành đơn ra ngoài
          </button>
          <button
            type="button"
            onClick={() => setMode("cancel")}
            className={`${buttonBase} border border-rose-300 bg-white text-rose-700`}
          >
            Hủy đơn về sớm
          </button>
        </div>
      )}

      {mode === "convert" && (
        <form action={convertAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input type="hidden" name="requestId" value={request.id} />
          <label className="text-xs font-semibold text-slate-700">
            Giờ ra (giữ nguyên)
            <input
              type="time"
              value={request.start_time}
              disabled
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-slate-100 p-2"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Giờ dự kiến quay lại
            <input
              required
              type="time"
              name="endTime"
              min={request.start_time}
              max={request.end_time}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Mục đích
            <select
              required
              name="reasonType"
              defaultValue=""
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2"
            >
              <option value="" disabled>
                Chọn mục đích
              </option>
              <option value="WORK">Việc công</option>
              <option value="PERSONAL">Việc riêng (tối đa 4 giờ)</option>
            </select>
          </label>
          {convertState.error && (
            <p className="text-xs text-rose-700 sm:col-span-2">{convertState.error}</p>
          )}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <ConfirmSubmitButton
              tone="primary"
              className={`${buttonBase} bg-[#005a3c] text-white`}
              title="Đổi thành đơn ra ngoài?"
              message="Đơn về sớm hết hiệu lực; đơn ra ngoài quay về Chờ duyệt và phải được duyệt lại trước khi ra."
              confirmLabel="Đổi đơn"
            >
              <PendingLabel idle="Xác nhận đổi đơn" busy="Đang đổi..." />
            </ConfirmSubmitButton>
            <button
              type="button"
              onClick={() => setMode("idle")}
              className={`${buttonBase} border border-slate-300 bg-white text-slate-700`}
            >
              Đóng
            </button>
          </div>
        </form>
      )}

      {mode === "cancel" && (
        <form action={cancelAction} className="space-y-3">
          <input type="hidden" name="requestId" value={request.id} />
          <label className="block text-xs font-semibold text-slate-700">
            Lý do hủy
            <textarea
              required
              name="cancelReason"
              minLength={5}
              maxLength={1000}
              rows={3}
              placeholder="Ví dụ: Xong việc sớm, ở lại làm hết ca..."
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-normal"
            />
          </label>
          {cancelState.error && (
            <p className="text-xs text-rose-700">{cancelState.error}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <ConfirmSubmitButton
              className={`${buttonBase} bg-rose-600 text-white hover:bg-rose-700`}
              title="Hủy đơn về sớm?"
              message="Đơn chuyển sang “Đã hủy” và không còn hiệu lực với Bảo vệ. Không thể hoàn tác."
              confirmLabel="Hủy đơn"
            >
              <PendingLabel idle="Xác nhận hủy đơn" busy="Đang hủy..." />
            </ConfirmSubmitButton>
            <button
              type="button"
              onClick={() => setMode("idle")}
              className={`${buttonBase} border border-slate-300 bg-white text-slate-700`}
            >
              Đóng
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
