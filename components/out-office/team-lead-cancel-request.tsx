"use client";

import { useEffect, useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { cancelOutOfficeByTeamLeadAction } from "@/lib/out-office/actions";
import ConfirmSubmitButton from "@/components/shared/confirm-submit-button";

const buttonBase =
  "min-h-11 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-50 sm:min-h-0";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <ConfirmSubmitButton
      disabled={pending}
      className={`${buttonBase} bg-rose-600 text-white hover:bg-rose-700`}
      title="Hủy đơn của thành viên?"
      message="Đơn chuyển sang “Đã hủy”, người nộp nhận thông báo kèm lý do. Không thể hoàn tác."
      confirmLabel="Hủy đơn"
    >
      {pending ? "Đang hủy..." : "Xác nhận hủy đơn"}
    </ConfirmSubmitButton>
  );
}

/** Trưởng nhóm hủy đơn ra ngoài / đi muộn / về sớm chưa hoàn tất của thành viên team. */
export default function TeamLeadCancelRequest({
  requestId,
  kindLabel,
}: {
  requestId: string;
  kindLabel: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(cancelOutOfficeByTeamLeadAction, {});

  useEffect(() => {
    if (state.success) router.refresh();
  }, [state.success, router]);

  return (
    <section className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-rose-950">
          Trưởng nhóm hủy {kindLabel}
        </h3>
        <p className="mt-1 text-xs text-rose-900">
          Dùng khi đơn của thành viên không còn đúng thực tế và chưa hoàn tất.
          Đơn chuyển sang “Đã hủy”, không tính vào thống kê; người nộp, quản lý
          trực tiếp (và Bảo vệ nếu đơn đã duyệt) nhận thông báo kèm lý do.
        </p>
      </div>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`${buttonBase} border border-rose-300 bg-white text-rose-700`}
        >
          Hủy đơn
        </button>
      ) : (
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="requestId" value={requestId} />
          <label className="block text-xs font-semibold text-slate-700">
            Lý do hủy
            <textarea
              name="cancelReason"
              required
              minLength={5}
              maxLength={1000}
              rows={3}
              placeholder="Ví dụ: Nhân viên không ra ngoài nữa..."
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm font-normal"
            />
          </label>
          {state.error && <p className="text-xs text-rose-700">{state.error}</p>}
          <div className="flex flex-wrap gap-2">
            <SubmitButton />
            <button
              type="button"
              onClick={() => setOpen(false)}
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
