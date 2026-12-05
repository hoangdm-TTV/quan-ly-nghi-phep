"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import {
  createLeaveRequestAction,
  LeaveActionState,
} from "@/lib/leave/actions";
import {
  Calendar,
  FileText,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Send,
} from "lucide-react";
import Link from "next/link";
import RequestReviewModal from "@/components/requests/request-review-modal";
import SignatureField from "@/components/signature/signature-field";
import {
  calculateLeaveDuration,
  formatLeavePeriod,
} from "@/lib/leave/day-part";
import type { LeavePeriod } from "@/lib/leave/day-part";

function formatDate(value: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function SubmitButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="inline-flex w-full items-center justify-center px-5 py-2.5 rounded-xl shadow-xs sm:w-auto text-sm font-bold text-white bg-[#005a3c] hover:bg-[#044e3f] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#005a3c] disabled:opacity-50 transition-all"
    >
      {pending ? (
        <>
          <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Đang gửi đơn...
        </>
      ) : (
        <>
          <Send className="w-4 h-4 mr-2" /> Ký và gửi đơn nghỉ phép
        </>
      )}
    </button>
  );
}

export default function LeaveForm({
  holidays,
  minimumLeaveStartDate,
  noticeExceptionDates,
}: {
  holidays: { start_date: string; end_date: string }[];
  minimumLeaveStartDate: string;
  noticeExceptionDates: string[];
}) {
  const initialState: LeaveActionState = {};
  const [state, formAction] = useFormState(
    createLeaveRequestAction,
    initialState,
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [startDayPart, setStartDayPart] = useState<LeavePeriod>("MORNING");
  const [endDayPart, setEndDayPart] = useState<LeavePeriod>("AFTERNOON");
  const [reviewData, setReviewData] = useState({
    startDate: "",
    endDate: "",
    startDayPart: "MORNING" as LeavePeriod,
    endDayPart: "AFTERNOON" as LeavePeriod,
    contactPhone: "",
    reason: "",
    handoverNote: "",
  });
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const calculatedDays = calculateLeaveDuration(
    startDate,
    endDate,
    startDayPart,
    endDayPart,
    holidays,
  );
  const isSundayOnlyRequest =
    Boolean(startDate) &&
    startDate === endDate &&
    new Date(`${startDate}T00:00:00.000Z`).getUTCDay() === 0;
  const isInvalidWorkingRange =
    Boolean(startDate) &&
    Boolean(endDate) &&
    calculatedDays <= 0 &&
    !isSundayOnlyRequest;
  const hasNoticeException = noticeExceptionDates.includes(startDate);
  const isNoticePeriodBlocked =
    Boolean(startDate) &&
    startDate < minimumLeaveStartDate &&
    !hasNoticeException;
  const isSubmitBlocked = isInvalidWorkingRange || isNoticePeriodBlocked;

  useEffect(() => {
    if (state.error) confirmedRef.current = false;
  }, [state.error]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirmedRef.current) {
      confirmedRef.current = false;
      return;
    }

    event.preventDefault();
    if (isSubmitBlocked) return;
    const data = new FormData(event.currentTarget);
    setReviewData({
      startDate: String(data.get("startDate") || ""),
      endDate: String(data.get("endDate") || ""),
      startDayPart: String(data.get("startDayPart") || "MORNING") as LeavePeriod,
      endDayPart: String(data.get("endDayPart") || "AFTERNOON") as LeavePeriod,
      contactPhone: String(data.get("contactPhone") || "").trim(),
      reason: String(data.get("reason") || "").trim(),
      handoverNote: String(data.get("handoverNote") || "").trim(),
    });
    setReviewOpen(true);
  }

  function confirmSubmit() {
    confirmedRef.current = true;
    setReviewOpen(false);
    formRef.current?.requestSubmit();
  }

  return (
    <>
      <form
        ref={formRef}
        action={formAction}
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        {state.error && (
          <div className="flex items-center p-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl">
            <AlertCircle className="w-4 h-4 mr-2 flex-shrink-0" />{" "}
            <span>{state.error}</span>
          </div>
        )}

        {isNoticePeriodBlocked && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <p>
              Đơn nghỉ phép cần gửi trước ít nhất 3 ngày. Ngày bắt đầu sớm nhất
              được gửi là {formatDate(minimumLeaveStartDate)}. Nếu có việc đột
              xuất, vui lòng liên hệ Giám đốc để xin mở ngoại lệ cho ngày này.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="startDate"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Từ ngày
            </label>
            <div className="relative">
              <input
                id="startDate"
                name="startDate"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="endDate"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Đến ngày
            </label>
            <div className="relative">
              <input
                id="endDate"
                name="endDate"
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
              />
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="contactPhone"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Số điện thoại liên hệ
          </label>
          <input
            id="contactPhone"
            name="contactPhone"
            type="tel"
            required
            minLength={9}
            maxLength={20}
            inputMode="tel"
            placeholder="Ví dụ: 0912 345 678"
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label
            htmlFor="startDayPart"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
          >
            Bắt đầu nghỉ từ buổi
            <select
              id="startDayPart"
              name="startDayPart"
              value={startDayPart}
              onChange={(event) =>
                setStartDayPart(event.target.value as LeavePeriod)
              }
              className="mt-1.5 block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
            >
              <option value="MORNING">Buổi sáng</option>
              <option value="AFTERNOON">Buổi chiều</option>
            </select>
          </label>
          <label
            htmlFor="endDayPart"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
          >
            Kết thúc nghỉ vào buổi
            <select
              id="endDayPart"
              name="endDayPart"
              value={endDayPart}
              onChange={(event) =>
                setEndDayPart(event.target.value as LeavePeriod)
              }
              className="mt-1.5 block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
            >
              <option value="MORNING">Buổi sáng</option>
              <option value="AFTERNOON">Buổi chiều</option>
            </select>
          </label>
          <p className="text-xs text-slate-500 sm:col-span-2">
            Ví dụ: nghỉ cả ngày thứ Hai đến sáng thứ Ba, chọn bắt đầu buổi sáng
            và kết thúc buổi sáng (1,5 ngày).
          </p>
        </div>

        {startDate && endDate && (
          <div className="p-4 bg-emerald-50/80 border border-emerald-200/90 rounded-xl text-xs sm:text-sm text-emerald-950 space-y-1">
            <p className="font-bold text-sm text-[#005a3c]">
              Số ngày phép bị trừ: {" "}
              <span className="text-base font-black">
                {calculatedDays.toLocaleString("vi-VN")}
              </span>{" "}
              ngày
            </p>
            {calculatedDays <= 0 && !isSundayOnlyRequest && (
              <p className="font-semibold text-rose-700">
                Khoảng ngày không có ngày làm việc hợp lệ. Hãy bỏ chọn Chủ Nhật
                hoặc ngày lễ; nếu chọn buổi chiều đến buổi sáng trong cùng ngày,
                hãy kiểm tra lại thứ tự buổi nghỉ.
              </p>
            )}
            {isSundayOnlyRequest && (
              <p className="font-semibold text-emerald-800">
                Chủ nhật vẫn được ghi nhận trong đơn; ngày này không bị trừ vào phép năm.
              </p>
            )}
            <p className="text-emerald-800 font-medium">
              • Lịch làm việc công ty: Thứ 2 – Thứ 7 (tự động trừ Chủ Nhật và
              ngày lễ đã khai báo).
            </p>
            <p className="text-emerald-800 font-medium">
              {calculatedDays <= 1
                ? "• Đơn này cần Giám đốc duyệt nếu tổng ngày nghỉ trong tháng vượt 1 ngày (tính cả đơn đang chờ và đã duyệt)."
                : "• Đơn trên 1 ngày luôn cần Giám đốc duyệt sau Trưởng phòng; Giám đốc cũng có thể duyệt trực tiếp."}
            </p>
          </div>
        )}

        <div>
          <label
            htmlFor="reason"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Lý do xin nghỉ phép
          </label>
          <textarea
            id="reason"
            name="reason"
            rows={4}
            required
            placeholder="Mô tả cụ thể lý do xin nghỉ phép (tối thiểu 5 ký tự)..."
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
          ></textarea>
        </div>

        <div>
          <label
            htmlFor="handoverNote"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Ghi chú bàn giao{" "}
            <span className="normal-case font-medium text-slate-400">
              (không bắt buộc)
            </span>
          </label>
          <textarea
            id="handoverNote"
            name="handoverNote"
            rows={3}
            maxLength={2000}
            placeholder="Công việc cần lưu ý hoặc bàn giao trong thời gian nghỉ..."
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
          ></textarea>
        </div>

        <SignatureField label="Chữ ký người làm đơn" />

        <div className="flex flex-col-reverse gap-3 pt-4 border-t border-slate-100 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/leave"
            className="inline-flex min-h-11 items-center justify-center text-sm font-bold text-slate-600 hover:text-slate-900 sm:min-h-0 sm:justify-start"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Quay lại danh sách
          </Link>
          <SubmitButton disabled={isSubmitBlocked} />
        </div>
      </form>

      <RequestReviewModal
        open={reviewOpen}
        title="Kiểm tra đơn nghỉ phép"
        description="Xem lại thông tin trước khi gửi đơn."
        onClose={() => setReviewOpen(false)}
        onConfirm={confirmSubmit}
        items={[
          { label: "Từ ngày", value: formatDate(reviewData.startDate) },
          { label: "Đến ngày", value: formatDate(reviewData.endDate) },
          {
            label: "Thời điểm nghỉ",
            value: formatLeavePeriod(
              reviewData.startDate,
              reviewData.endDate,
              reviewData.startDayPart,
              reviewData.endDayPart,
            ),
          },
          {
            label: "Số ngày phép bị trừ",
            value: `${calculateLeaveDuration(
              reviewData.startDate,
              reviewData.endDate,
              reviewData.startDayPart,
              reviewData.endDayPart,
              holidays,
            ).toLocaleString("vi-VN")} ngày`,
            emphasis: true,
          },
          { label: "Số điện thoại liên hệ", value: reviewData.contactPhone },
          { label: "Lý do nghỉ phép", value: reviewData.reason },
          { label: "Bàn giao", value: reviewData.handoverNote || "Không có" },
        ]}
      />
    </>
  );
}
