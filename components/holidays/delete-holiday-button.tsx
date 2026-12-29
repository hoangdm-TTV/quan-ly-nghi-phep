"use client";

import { useId, useState, useActionState } from "react";
import {
  deleteHolidayAction,
  HolidayActionState,
} from "@/lib/holidays/actions";
import { Trash2, AlertCircle } from "lucide-react";
import Modal from "@/components/shared/modal";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import Button from "@/components/ui/button";

interface DeleteHolidayButtonProps {
  holidayId: string;
  holidayName: string;
}

export default function DeleteHolidayButton({
  holidayId,
  holidayName,
}: DeleteHolidayButtonProps) {
  const [showConfirm, setShowConfirm] = useState(false);
  const titleId = useId();
  const initialState: HolidayActionState = {};
  const [state, formAction] = useActionState(deleteHolidayAction, initialState);

  return (
    <>
      <button
        onClick={() => setShowConfirm(true)}
        className="inline-flex h-11 w-11 items-center justify-center text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors mouse:h-9 mouse:w-9"
        title="Xóa ngày lễ"
        aria-label={`Xóa ngày lễ ${holidayName}`}
      >
        <Trash2 className="w-4 h-4" />
      </button>

      <Modal
        open={showConfirm}
        onClose={() => setShowConfirm(false)}
        size="sm"
        labelledBy={titleId}
        overlayClassName="bg-slate-900/50 backdrop-blur-sm"
        panelClassName="rounded-xl border border-slate-200"
        bodyClassName="p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 id={titleId} className="text-sm font-bold text-slate-900">
              Xác nhận xóa
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Bạn có chắc muốn xóa ngày lễ &ldquo;{holidayName}&rdquo;?
            </p>
          </div>
        </div>

        {state.error && (
          <div className="flex items-center p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
            <AlertCircle className="w-3.5 h-3.5 mr-1.5 flex-shrink-0" />
            <span>{state.error}</span>
          </div>
        )}

        <form
          action={formAction}
          className="flex items-center justify-end gap-2"
        >
          <input type="hidden" name="id" value={holidayId} />
          <Button variant="secondary" onClick={() => setShowConfirm(false)}>
            Hủy
          </Button>
          <PendingSubmitButton variant="danger" icon={Trash2} pendingLabel="Đang xóa...">
            Xóa
          </PendingSubmitButton>
        </form>
      </Modal>
    </>
  );
}
