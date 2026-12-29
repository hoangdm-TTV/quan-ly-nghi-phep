"use client";

import { useState } from "react";
import {
  createOutOfficeRequestAction,
  OutOfficeActionState,
} from "@/lib/out-office/actions";
import {
  calculateEstimatedHours,
  MAX_LIMITED_OUT_OFFICE_HOURS,
} from "@/lib/out-office/calculator";
import { addMinutesToTime } from "@/lib/out-office/quick-time";
import { SHIFT_END, SHIFT_START } from "@/lib/out-office/request-rules";
import {
  ArrowLeft,
  ChevronDown,
  Send,
  Clock,
  Briefcase,
  UserCheck,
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
import FormErrorAlert from "@/components/shared/form-error-alert";
import DateInput from "@/components/shared/date-input";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { formatDateTimeVN, formatIsoDateOrDash } from "@/lib/date-time";

function calculateHoursClient(start: string, end: string): number {
  if (
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(start) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) ||
    end <= start
  ) {
    return 0;
  }
  return calculateEstimatedHours(start, end);
}

const SUBMIT_LABELS = {
  OUTING: "Ký và gửi đơn xin ra ngoài",
  LATE_ARRIVAL: "Gửi khai báo đi muộn",
  EARLY_DEPARTURE: "Ký và gửi đơn xin về sớm",
} as const;

type RequestKind = keyof typeof SUBMIT_LABELS;

/** Giờ cố định của từng loại; đơn ra ngoài tự nhập cả hai. */
const FIXED_TIMES: Record<RequestKind, { start: string; end: string }> = {
  OUTING: { start: "", end: "" },
  LATE_ARRIVAL: { start: SHIFT_START, end: "" },
  EARLY_DEPARTURE: { start: "", end: SHIFT_END },
};

/** Theo đơn thật tháng 12/2026: đa số đi 1–2,5 giờ, chỉ 2% đi 30 phút. */
const QUICK_DURATIONS = [
  { label: "+1 giờ", minutes: 60 },
  { label: "+1,5 giờ", minutes: 90 },
  { label: "+2 giờ", minutes: 120 },
];

const quickButtonClass =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-1 text-sm sm:px-3 font-semibold text-slate-700 hover:bg-slate-50 mouse:min-h-9 sm:text-xs";

function currentTimeVN() {
  return formatDateTimeVN(new Date()).slice(0, 5);
}

export default function OutOfficeForm({ userId }: { userId: string }) {
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [requestDate, setRequestDate] = useState(todayStr);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [requestKind, setRequestKind] = useState<RequestKind>("OUTING");
  const [reasonType, setReasonType] = useState<"WORK" | "PERSONAL">("WORK");
  const [reason, setReason] = useState("");
  const draftKey = requestDraftKey(userId, "out-office");

  const {
    state,
    formAction,
    formRef,
    handleSubmit,
    reviewOpen,
    closeReview,
    confirmSubmit,
  } = useRequestForm<OutOfficeActionState>({
    form: "OUT_OFFICE",
    draftKey,
    action: createOutOfficeRequestAction,
    onReview: () => true,
  });

  const fixedTimes = FIXED_TIMES[requestKind];
  const { restored, dismiss } = useRequestDraft(
    draftKey,
    { requestDate, startTime, endTime, requestKind, reasonType, reason },
    Boolean(reason) || startTime !== fixedTimes.start || endTime !== fixedTimes.end,
    (draft) => {
      const kind: RequestKind =
        draft.requestKind === "LATE_ARRIVAL" || draft.requestKind === "EARLY_DEPARTURE"
          ? draft.requestKind
          : "OUTING";
      // Nháp của hôm trước: giữ lý do, bỏ ngày giờ đã qua.
      const isOutdated = !draft.requestDate || draft.requestDate < todayStr;
      setRequestKind(kind);
      setRequestDate(isOutdated ? todayStr : draft.requestDate);
      setStartTime(FIXED_TIMES[kind].start || (isOutdated ? "" : (draft.startTime ?? "")));
      setEndTime(FIXED_TIMES[kind].end || (isOutdated ? "" : (draft.endTime ?? "")));
      setReasonType(draft.reasonType === "PERSONAL" ? "PERSONAL" : "WORK");
      setReason(draft.reason ?? "");
    },
  );

  const isToday = requestDate === todayStr;
  const hasValidTimeRange =
    /^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) &&
    endTime > startTime;
  const diffHours = calculateHoursClient(startTime, endTime);
  const durationLimitApplies =
    requestKind !== "OUTING" || reasonType === "PERSONAL";
  const exceedsDurationLimit =
    durationLimitApplies && diffHours > MAX_LIMITED_OUT_OFFICE_HOURS;

  function changeRequestKind(kind: RequestKind) {
    setRequestKind(kind);
    setStartTime(FIXED_TIMES[kind].start);
    setEndTime(FIXED_TIMES[kind].end);
  }

  function resetForm() {
    clearRequestDraft(draftKey);
    setRequestDate(todayStr);
    changeRequestKind("OUTING");
    setReasonType("WORK");
    setReason("");
    dismiss();
  }

  function addDuration(minutes: number) {
    const start = startTime || currentTimeVN();
    setStartTime(start);
    setEndTime(addMinutesToTime(start, minutes));
  }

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

        <fieldset>
          <legend className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Loại khai báo</legend>
          <div className="grid grid-cols-3 gap-2">
            {([
              ["OUTING", "Ra ngoài"],
              ["LATE_ARRIVAL", "Đi muộn"],
              ["EARLY_DEPARTURE", "Về sớm"],
            ] as const).map(([kind, label]) => (
              <ChoiceTile
                key={kind}
                name="requestKind"
                value={kind}
                checked={requestKind === kind}
                onSelect={() => changeRequestKind(kind)}
              >
                {label}
              </ChoiceTile>
            ))}
          </div>
        </fieldset>

        <details className="group rounded-xl border border-amber-200/90 bg-amber-50/80 text-sm text-amber-950">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 font-semibold [&::-webkit-details-marker]:hidden">
            {requestKind === "LATE_ARRIVAL"
              ? "Chỉ ghi nhận, không cần duyệt"
              : requestKind === "EARLY_DEPARTURE"
                ? "Cần duyệt trước, Bảo vệ xác nhận khi về"
                : "Cần duyệt trước khi ra ngoài"}
            <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="space-y-1 px-4 pb-3">
            {requestKind === "LATE_ARRIVAL" ? (
              <p>Hệ thống gửi ghi nhận cho quản lý; giờ bắt đầu làm cố định 07:30.</p>
            ) : requestKind === "EARLY_DEPARTURE" ? (
              <p>Quản lý duyệt như đơn ra ngoài. Giờ kết thúc làm cố định 18:00; sau khi duyệt, Bảo vệ xác nhận thời điểm rời công ty.</p>
            ) : (
              <>
                <p>1. <strong>Xin phép:</strong> chỉ ra ngoài sau khi Quản lý trực tiếp hoặc Giám đốc duyệt.</p>
                <p>2. <strong>Khi bắt đầu ra:</strong> xuất trình đơn đã duyệt cho Bảo vệ để xác nhận giờ thực tế.</p>
                <p>3. <strong>Khi quay lại:</strong> mở đơn và tải ảnh Timemark, hoặc nhờ Kế toán xác nhận.</p>
              </>
            )}
          </div>
        </details>

        <div>
          <label
            htmlFor="requestDate"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Ngày áp dụng
          </label>
          <DateInput
            id="requestDate"
            name="requestDate"
            required
            value={requestDate}
            onChange={setRequestDate}
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          />
        </div>

        <div className="grid grid-cols-2 items-end gap-3 sm:gap-4">
          <div>
            <label
              htmlFor="startTime"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              {requestKind === "LATE_ARRIVAL" ? "Giờ vào làm (cố định)" : requestKind === "EARLY_DEPARTURE" ? "Giờ rời công ty" : "Giờ bắt đầu đi"}
            </label>
            <input
              id="startTime"
              name="startTime"
              type="time"
              required
              value={startTime}
              disabled={requestKind === "LATE_ARRIVAL"}
              onChange={(e) => setStartTime(e.target.value)}
              className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
            />
            {requestKind === "LATE_ARRIVAL" && <input type="hidden" name="startTime" value="07:30" />}
          </div>
          <div>
            <label
              htmlFor="endTime"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              {requestKind === "LATE_ARRIVAL" ? "Giờ đến làm" : requestKind === "EARLY_DEPARTURE" ? "Giờ tan làm (cố định)" : "Giờ về dự kiến"}
            </label>
            <input
              id="endTime"
              name="endTime"
              type="time"
              required
              value={endTime}
              disabled={requestKind === "EARLY_DEPARTURE"}
              onChange={(e) => setEndTime(e.target.value)}
              className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
            />
            {requestKind === "EARLY_DEPARTURE" && <input type="hidden" name="endTime" value="18:00" />}
          </div>
        </div>

        {(isToday || requestKind === "OUTING") && (
          <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Chọn giờ nhanh">
            {isToday && (
              <button
                type="button"
                className={quickButtonClass}
                onClick={() =>
                  requestKind === "LATE_ARRIVAL"
                    ? setEndTime(currentTimeVN())
                    : setStartTime(currentTimeVN())
                }
              >
                Bây giờ
              </button>
            )}
            {requestKind === "OUTING" &&
              (isToday || startTime) &&
              QUICK_DURATIONS.map(({ label, minutes }) => (
                <button
                  key={minutes}
                  type="button"
                  className={quickButtonClass}
                  onClick={() => addDuration(minutes)}
                >
                  {label}
                </button>
              ))}
          </div>
        )}

        {startTime && endTime && (
          <div className="p-3.5 bg-blue-50/80 border border-blue-200/80 rounded-xl text-xs sm:text-sm text-blue-950 flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
              <Clock className="w-4 h-4 text-blue-700" /> {requestKind === "LATE_ARRIVAL" ? "Thời gian đi muộn trong giờ làm:" : requestKind === "EARLY_DEPARTURE" ? "Thời gian về sớm trong giờ làm:" : "Thời gian ra ngoài trong giờ làm:"}
            </span>
            <span className="font-black text-sm text-blue-800">
              {diffHours > 0
                ? `${diffHours.toLocaleString("vi-VN")} giờ`
                : hasValidTimeRange
                  ? "0 giờ"
                  : "Giờ kết thúc phải sau giờ bắt đầu"}
            </span>
          </div>
        )}
        {startTime && endTime && (
          <div className="space-y-1">
            <p className="text-xs text-slate-500">
              Chỉ tính giờ làm từ 07:30–11:40 và 13:15–18:00; giờ nghỉ trưa và ngoài ca không tính.
            </p>
            {exceedsDurationLimit && (
              <p role="alert" className="text-xs font-semibold text-rose-700">
                Đơn việc riêng, đi muộn hoặc về sớm không được vượt quá 4 giờ làm việc.
              </p>
            )}
          </div>
        )}

        {requestKind === "OUTING" ? (
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Mục đích / loại lý do
            </label>
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <label
                className={`flex items-center gap-2.5 p-3.5 border rounded-xl cursor-pointer transition-all ${reasonType === "WORK" ? "bg-emerald-50 border-brand text-brand font-bold shadow-2xs" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}
              >
                <input
                  type="radio"
                  name="reasonType"
                  value="WORK"
                  checked={reasonType === "WORK"}
                  onChange={() => setReasonType("WORK")}
                  className="text-brand focus:ring-brand"
                />
                <Briefcase className="h-4 w-4 shrink-0 text-brand max-[399px]:hidden" />
                <span className="whitespace-nowrap">Việc công</span>
              </label>
              <label
                className={`flex items-center gap-2.5 p-3.5 border rounded-xl cursor-pointer transition-all ${reasonType === "PERSONAL" ? "bg-slate-100 border-slate-400 text-slate-900 font-bold shadow-2xs" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}
              >
                <input
                  type="radio"
                  name="reasonType"
                  value="PERSONAL"
                  checked={reasonType === "PERSONAL"}
                  onChange={() => setReasonType("PERSONAL")}
                  className="text-slate-700 focus:ring-slate-700"
                />
                <UserCheck className="h-4 w-4 shrink-0 text-slate-600 max-[399px]:hidden" />
                <span className="whitespace-nowrap">Việc riêng</span>
              </label>
            </div>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="reason"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Nội dung lý do cụ thể
          </label>
          <textarea
            id="reason"
            name="reason"
            rows={3}
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder={
              requestKind === "OUTING"
                ? "VD: Đi gặp khách hàng A tại Quận 1 / Đi giải quyết thủ tục cá nhân..."
                : requestKind === "LATE_ARRIVAL"
                  ? "Mô tả lý do đến làm muộn..."
                  : "Mô tả lý do xin về sớm..."
            }
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand"
          ></textarea>
        </div>

        <SignatureField label="Chữ ký người làm đơn" />

        <div className="flex flex-col-reverse gap-3 pt-4 border-t border-slate-100 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/out-office"
            className="inline-flex min-h-11 items-center justify-center text-sm font-bold text-slate-600 hover:text-slate-900 mouse:min-h-0 sm:justify-start"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Quay lại danh sách
          </Link>
          <PendingSubmitButton
            icon={Send}
            pendingLabel="Đang gửi đơn..."
            disabled={exceedsDurationLimit}
            className="w-full px-5 sm:w-auto"
          >
            {SUBMIT_LABELS[requestKind]}
          </PendingSubmitButton>
        </div>
      </form>

      <RequestReviewModal
        open={reviewOpen}
        title="Kiểm tra đơn xin ra ngoài"
        description="Xem lại thông tin trước khi gửi đơn."
        onClose={closeReview}
        onConfirm={confirmSubmit}
        items={[
          {
            label: "Loại khai báo",
            value: requestKind === "LATE_ARRIVAL" ? "Đi muộn (không cần duyệt)" : requestKind === "EARLY_DEPARTURE" ? "Về sớm (cần duyệt)" : "Ra ngoài",
          },
          {
            label: "Ngày áp dụng",
            value: formatIsoDateOrDash(requestDate),
          },
          {
            label: "Khung giờ",
            value: `${startTime || "—"} – ${endTime || "—"}`,
          },
          {
            label: "Thời lượng trong giờ làm việc",
            value: `${diffHours.toLocaleString("vi-VN")} giờ`,
            emphasis: true,
          },
          ...(requestKind === "OUTING"
            ? [
                {
                  label: "Mục đích",
                  value:
                    reasonType === "PERSONAL"
                      ? "Việc riêng"
                      : "Việc công",
                },
              ]
            : []),
          { label: "Nội dung lý do", value: reason.trim() },
        ]}
      />
    </>
  );
}
