"use client";

import { useRef, useState } from "react";
import {
  createLeaveRequestAction,
  LeaveActionState,
} from "@/lib/leave/actions";
import {
  AlertCircle,
  ArrowLeft,
  Send,
} from "lucide-react";
import Link from "next/link";
import ChoiceTile from "@/components/requests/choice-tile";
import DraftNotice from "@/components/requests/draft-notice";
import {
  clearRequestDraft,
  requestDraftKey,
  useRequestDraft,
} from "@/components/requests/request-draft";
import { useRequestForm } from "@/components/requests/use-request-form";
import RequestReviewModal from "@/components/requests/request-review-modal";
import SignatureField from "@/components/signature/signature-field";
import {
  calculateLeaveDuration,
  formatLeavePeriod,
} from "@/lib/leave/day-part";
import type { LeavePeriod } from "@/lib/leave/day-part";
import FormErrorAlert from "@/components/shared/form-error-alert";
import DateInput from "@/components/shared/date-input";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { formatIsoDateOrDash } from "@/lib/date-time";

const DAY_CHOICES: ReadonlyArray<{ label: string; start: LeavePeriod; end: LeavePeriod }> = [
  { label: "Cả ngày", start: "MORNING", end: "AFTERNOON" },
  { label: "Buổi sáng", start: "MORNING", end: "MORNING" },
  { label: "Buổi chiều", start: "AFTERNOON", end: "AFTERNOON" },
];

function toLeavePeriod(value: string | undefined, fallback: LeavePeriod): LeavePeriod {
  return value === "MORNING" || value === "AFTERNOON" ? value : fallback;
}

export default function LeaveForm({
  userId,
  defaultContactPhone,
  holidays,
  minimumLeaveStartDate,
  noticeExceptionDates,
}: {
  userId: string;
  /** Số điện thoại trong đơn gần nhất, điền sẵn để khỏi gõ lại. */
  defaultContactPhone: string;
  holidays: { start_date: string; end_date: string }[];
  minimumLeaveStartDate: string;
  noticeExceptionDates: string[];
}) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [startDayPart, setStartDayPart] = useState<LeavePeriod>("MORNING");
  const [endDayPart, setEndDayPart] = useState<LeavePeriod>("AFTERNOON");
  const [contactPhone, setContactPhone] = useState(defaultContactPhone);
  const [reason, setReason] = useState("");
  const [handoverNote, setHandoverNote] = useState("");
  /** Người dùng đã tự chọn "Đến ngày" thì thôi chạy theo "Từ ngày". */
  const endPickedRef = useRef(false);
  const wasSingleDayRef = useRef(true);
  const isSingleDay = !startDate || !endDate || startDate === endDate;
  const draftKey = requestDraftKey(userId, "leave");

  const {
    state,
    formAction,
    formRef,
    handleSubmit,
    reviewOpen,
    closeReview,
    confirmSubmit,
  } = useRequestForm<LeaveActionState>({
    form: "LEAVE",
    draftKey,
    action: createLeaveRequestAction,
    onReview: () => !isSubmitBlocked,
  });

  const { restored, dismiss } = useRequestDraft(
    draftKey,
    { startDate, endDate, startDayPart, endDayPart, contactPhone, reason, handoverNote },
    Boolean(
      startDate || endDate || reason || handoverNote || contactPhone !== defaultContactPhone,
    ),
    (draft) => {
      const start = draft.startDate ?? "";
      const end = draft.endDate ?? "";
      endPickedRef.current = Boolean(end) && end !== start;
      wasSingleDayRef.current = !start || !end || start === end;
      setStartDate(start);
      setEndDate(end);
      setStartDayPart(toLeavePeriod(draft.startDayPart, "MORNING"));
      setEndDayPart(toLeavePeriod(draft.endDayPart, "AFTERNOON"));
      setContactPhone(draft.contactPhone ?? defaultContactPhone);
      setReason(draft.reason ?? "");
      setHandoverNote(draft.handoverNote ?? "");
    },
  );

  function changeDates(nextStart: string, nextEnd: string) {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    if (!nextStart || !nextEnd) return;
    // Buổi nghỉ của một ngày và của nhiều ngày có ý nghĩa khác nhau: đổi kiểu thì chọn lại từ đầu.
    const single = nextStart === nextEnd;
    if (single !== wasSingleDayRef.current) {
      setStartDayPart("MORNING");
      setEndDayPart("AFTERNOON");
    }
    wasSingleDayRef.current = single;
  }

  function changeStartDate(next: string) {
    const follows = Boolean(next) && (!endPickedRef.current || !endDate || endDate < next);
    changeDates(next, follows ? next : endDate);
  }

  function changeEndDate(next: string) {
    endPickedRef.current = Boolean(next);
    changeDates(startDate, next);
  }

  function resetForm() {
    clearRequestDraft(draftKey);
    endPickedRef.current = false;
    wasSingleDayRef.current = true;
    setStartDate("");
    setEndDate("");
    setStartDayPart("MORNING");
    setEndDayPart("AFTERNOON");
    setContactPhone(defaultContactPhone);
    setReason("");
    setHandoverNote("");
    dismiss();
  }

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

  return (
    <>
      <form
        ref={formRef}
        action={formAction}
        onSubmit={handleSubmit}
        className="space-y-5 sm:space-y-6"
      >
        {restored && <DraftNotice onDiscard={resetForm} />}
        <FormErrorAlert state={state} />

        {isNoticePeriodBlocked && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <p>
              Đơn nghỉ phép cần gửi trước ít nhất 3 ngày. Ngày bắt đầu sớm nhất
              được gửi là {formatIsoDateOrDash(minimumLeaveStartDate)}. Nếu có việc đột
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
              <DateInput
                id="startDate"
                name="startDate"
                required
                value={startDate}
                onChange={changeStartDate}
                className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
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
              <DateInput
                id="endDate"
                name="endDate"
                required
                min={startDate}
                value={endDate}
                onChange={changeEndDate}
                className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
              />
            </div>
          </div>
        </div>

        {isSingleDay ? (
          <fieldset>
            <legend className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-700">
              Buổi nghỉ
            </legend>
            <input type="hidden" name="startDayPart" value={startDayPart} />
            <input type="hidden" name="endDayPart" value={endDayPart} />
            <div className="grid grid-cols-3 gap-2">
              {DAY_CHOICES.map(({ label, start, end }) => (
                <ChoiceTile
                  key={label}
                  name="dayChoice"
                  value={label}
                  checked={startDayPart === start && endDayPart === end}
                  onSelect={() => {
                    setStartDayPart(start);
                    setEndDayPart(end);
                  }}
                >
                  {label}
                </ChoiceTile>
              ))}
            </div>
          </fieldset>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <label
              htmlFor="startDayPart"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
            >
              Ngày đầu nghỉ từ
              <select
                id="startDayPart"
                name="startDayPart"
                value={startDayPart}
                onChange={(event) =>
                  setStartDayPart(event.target.value as LeavePeriod)
                }
                className="mt-1.5 block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
              >
                <option value="MORNING">Buổi sáng</option>
                <option value="AFTERNOON">Buổi chiều</option>
              </select>
            </label>
            <label
              htmlFor="endDayPart"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
            >
              Ngày cuối nghỉ đến hết
              <select
                id="endDayPart"
                name="endDayPart"
                value={endDayPart}
                onChange={(event) =>
                  setEndDayPart(event.target.value as LeavePeriod)
                }
                className="mt-1.5 block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
              >
                <option value="MORNING">Buổi sáng</option>
                <option value="AFTERNOON">Buổi chiều</option>
              </select>
            </label>
            <p className="text-xs text-slate-500 col-span-2">
              Ví dụ: nghỉ cả ngày thứ Hai đến sáng thứ Ba, chọn từ buổi sáng
              đến hết buổi sáng (1,5 ngày).
            </p>
          </div>
        )}

        {startDate && endDate && (
          <div className="p-4 bg-emerald-50/80 border border-emerald-200/90 rounded-xl text-xs sm:text-sm text-emerald-950 space-y-1">
            <p className="font-bold text-sm text-brand">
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
            rows={3}
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Mô tả cụ thể lý do xin nghỉ phép (tối thiểu 5 ký tự)..."
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          ></textarea>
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
            autoComplete="tel"
            value={contactPhone}
            onChange={(event) => setContactPhone(event.target.value)}
            required
            minLength={9}
            maxLength={20}
            inputMode="tel"
            placeholder="Ví dụ: 0912 345 678"
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          />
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
            rows={2}
            maxLength={2000}
            value={handoverNote}
            onChange={(event) => setHandoverNote(event.target.value)}
            placeholder="Công việc cần lưu ý hoặc bàn giao trong thời gian nghỉ..."
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          ></textarea>
        </div>

        <SignatureField label="Chữ ký người làm đơn" />

        <div className="flex flex-col-reverse gap-3 pt-4 border-t border-slate-100 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/leave"
            className="inline-flex min-h-11 items-center justify-center text-sm font-bold text-slate-600 hover:text-slate-900 mouse:min-h-0 sm:justify-start"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Quay lại danh sách
          </Link>
          <PendingSubmitButton
            icon={Send}
            pendingLabel="Đang gửi đơn..."
            disabled={isSubmitBlocked}
            className="w-full px-5 sm:w-auto"
          >
            Ký và gửi đơn nghỉ phép
          </PendingSubmitButton>
        </div>
      </form>

      <RequestReviewModal
        open={reviewOpen}
        title="Kiểm tra đơn nghỉ phép"
        description="Xem lại thông tin trước khi gửi đơn."
        onClose={closeReview}
        onConfirm={confirmSubmit}
        items={[
          { label: "Từ ngày", value: formatIsoDateOrDash(startDate) },
          { label: "Đến ngày", value: formatIsoDateOrDash(endDate) },
          {
            label: "Thời điểm nghỉ",
            value: formatLeavePeriod(
              startDate,
              endDate,
              startDayPart,
              endDayPart,
            ),
          },
          {
            label: "Số ngày phép bị trừ",
            value: `${calculateLeaveDuration(
              startDate,
              endDate,
              startDayPart,
              endDayPart,
              holidays,
            ).toLocaleString("vi-VN")} ngày`,
            emphasis: true,
          },
          { label: "Số điện thoại liên hệ", value: contactPhone.trim() },
          { label: "Lý do nghỉ phép", value: reason.trim() },
          { label: "Bàn giao", value: handoverNote.trim() || "Không có" },
        ]}
      />
    </>
  );
}
