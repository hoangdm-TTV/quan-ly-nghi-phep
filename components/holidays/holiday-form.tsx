"use client";

import { useEffect, useId, useState, useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  createHolidayAction,
  updateHolidayAction,
  HolidayActionState,
} from "@/lib/holidays/actions";
import { Calendar, AlertCircle, Loader2, Send, X } from "lucide-react";
import Modal from "@/components/shared/modal";
import DateInput from "@/components/shared/date-input";

interface HolidayFormProps {
  mode: "create" | "edit";
  holiday?: {
    id: string;
    name: string;
    start_date: string;
    end_date: string;
    is_active: boolean;
  };
  onCancel: () => void;
}

function SubmitButton({
  label,
  onPendingChange,
}: {
  label: string;
  onPendingChange: (pending: boolean) => void;
}) {
  const { pending } = useFormStatus();
  // Báo trạng thái đang gửi ra ngoài form để modal không đóng khi bấm nền.
  useEffect(() => {
    onPendingChange(pending);
  }, [pending, onPendingChange]);
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex w-full items-center justify-center px-4 py-2.5 border border-transparent text-sm font-semibold rounded-lg sm:w-auto shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition-colors"
    >
      {pending ? (
        <>
          <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
          Đang lưu...
        </>
      ) : (
        <>
          <Send className="w-3.5 h-3.5 mr-1.5" />
          {label}
        </>
      )}
    </button>
  );
}

export default function HolidayForm({
  mode,
  holiday,
  onCancel,
}: HolidayFormProps) {
  const action = mode === "create" ? createHolidayAction : updateHolidayAction;
  const initialState: HolidayActionState = {};
  const [state, formAction] = useActionState(action, initialState);
  const titleId = useId();

  // Lưu thành công → đóng modal; danh sách tự cập nhật nhờ revalidatePath.
  useEffect(() => {
    if (state.success) onCancel();
  }, [state.success, onCancel]);

  const [name, setName] = useState(holiday?.name || "");
  const [startDate, setStartDate] = useState(holiday?.start_date || "");
  const [endDate, setEndDate] = useState(holiday?.end_date || "");
  const [isActive, setIsActive] = useState(holiday ? holiday.is_active : true);
  const [submitting, setSubmitting] = useState(false);
  // Đang lưu thì không đóng (Esc, nút X, Hủy, bấm nền) để không mất kết quả lưu.
  const handleClose = () => {
    if (!submitting) onCancel();
  };
  // Đã nhập dở thì bấm nền không đóng (vd chạm vùng trống để ẩn bàn phím trên điện thoại).
  const isDirty =
    name !== (holiday?.name || "") ||
    startDate !== (holiday?.start_date || "") ||
    endDate !== (holiday?.end_date || "") ||
    isActive !== (holiday ? holiday.is_active : true);

  return (
    <Modal
      open
      onClose={handleClose}
      closeOnBackdrop={!isDirty}
      size="md"
      labelledBy={titleId}
      overlayClassName="items-start bg-slate-900/50 backdrop-blur-sm sm:items-center"
      panelClassName="rounded-xl border border-slate-200"
      bodyClassName="p-0 sm:p-0"
      header={
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h3
            id={titleId}
            className="text-sm font-bold text-slate-900 flex items-center gap-2"
          >
            <Calendar className="w-4 h-4 text-blue-600" />
            {mode === "create" ? "Thêm ngày lễ mới" : "Chỉnh sửa ngày lễ"}
          </h3>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Đóng"
            className="inline-flex h-11 w-11 items-center justify-center text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:w-9"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      }
    >
      <form action={formAction} className="p-6 space-y-4">
        {state.error && (
          <div className="flex items-center p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
            <AlertCircle className="w-4 h-4 mr-2 flex-shrink-0" />
            <span>{state.error}</span>
          </div>
        )}

        {mode === "edit" && holiday && (
          <input type="hidden" name="id" value={holiday.id} />
        )}

        <div>
          <label
            htmlFor="name"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Tên ngày lễ
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="VD: Tết Nguyên Đán, Ngày Quốc khánh..."
            className="block w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="startDate"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Từ ngày
            </label>
            <DateInput
              id="startDate"
              name="startDate"
              required
              value={startDate}
              onChange={setStartDate}
              className="block w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
          <div>
            <label
              htmlFor="endDate"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Đến ngày
            </label>
            <DateInput
              id="endDate"
              name="endDate"
              required
              min={startDate}
              value={endDate}
              onChange={setEndDate}
              className="block w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              name="isActive"
              value="true"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Áp dụng (bật/tắt ngày lễ)</span>
          </label>
        </div>

        {startDate && endDate && endDate >= startDate && (
          <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg text-xs text-blue-800">
            {startDate === endDate ? (
              <p>
                Ngày lễ 1 ngày:{" "}
                <span className="font-semibold">{startDate}</span>
              </p>
            ) : (
              <p>
                Ngày lễ từ <span className="font-semibold">{startDate}</span>{" "}
                đến <span className="font-semibold">{endDate}</span> (
                {Math.round(
                  (new Date(endDate).getTime() -
                    new Date(startDate).getTime()) /
                    86400000,
                ) + 1}{" "}
                ngày)
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="px-3.5 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Hủy
          </button>
          <SubmitButton
            label={mode === "create" ? "Thêm ngày lễ" : "Lưu thay đổi"}
            onPendingChange={setSubmitting}
          />
        </div>
      </form>
    </Modal>
  );
}
