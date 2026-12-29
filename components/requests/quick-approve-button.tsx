"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import ConfirmDialog from "@/components/shared/confirm-dialog";
import { approveLeaveRequestAction } from "@/lib/leave/actions";
import { approveOutOfficeRequestAction } from "@/lib/out-office/actions";

/** Duyệt nhanh đơn ngay trong danh sách: hộp xác nhận kèm ghi chú tuỳ chọn. */
export default function QuickApproveButton({
  requestType,
  requestId,
  employeeName,
}: {
  requestType: "LEAVE" | "OUT_OFFICE";
  requestId: string;
  employeeName: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const label = requestType === "LEAVE" ? "đơn nghỉ phép" : "đơn";

  function openDialog() {
    setComment("");
    setError(undefined);
    setOpen(true);
  }

  function approve() {
    const formData = new FormData();
    formData.set("requestId", requestId);
    if (comment.trim()) formData.set("comment", comment.trim());
    startTransition(async () => {
      const action =
        requestType === "LEAVE"
          ? approveLeaveRequestAction
          : approveOutOfficeRequestAction;
      const result = await action(null, formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="inline-flex min-h-11 items-center rounded-lg border border-emerald-600 bg-emerald-600 px-3 mouse:min-h-0 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
      >
        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
        Duyệt
      </button>
      <ConfirmDialog
        open={open}
        tone="primary"
        title={`Duyệt ${label} của ${employeeName}?`}
        message="Đơn sẽ được phê duyệt và người nộp nhận thông báo."
        confirmLabel="Xác nhận duyệt"
        pending={pending}
        error={error}
        onCancel={() => setOpen(false)}
        onConfirm={approve}
      >
        <label className="block text-xs font-semibold text-slate-700">
          Ghi chú phê duyệt (không bắt buộc)
          <input
            type="text"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={500}
            placeholder="VD: Đồng ý..."
            className="mt-1 block w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-900 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
        </label>
      </ConfirmDialog>
    </>
  );
}
