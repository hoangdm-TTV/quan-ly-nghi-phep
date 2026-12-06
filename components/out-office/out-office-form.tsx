"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import {
  createOutOfficeRequestAction,
  OutOfficeActionState,
} from "@/lib/out-office/actions";
import {
  calculateEstimatedHours,
  MAX_LIMITED_OUT_OFFICE_HOURS,
} from "@/lib/out-office/calculator";
import {
  AlertCircle,
  Loader2,
  ArrowLeft,
  Send,
  Clock,
  Briefcase,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import RequestReviewModal from "@/components/requests/request-review-modal";
import SignatureField from "@/components/signature/signature-field";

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

function formatDate(value: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function SubmitButton({
  requestKind,
  disabled,
}: {
  requestKind: "OUTING" | "LATE_ARRIVAL" | "EARLY_DEPARTURE";
  disabled: boolean;
}) {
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
          <Send className="w-4 h-4 mr-2" /> {requestKind === "LATE_ARRIVAL" ? "Gửi khai báo đi muộn" : requestKind === "EARLY_DEPARTURE" ? "Ký và gửi đơn xin về sớm" : "Ký và gửi đơn xin ra ngoài"}
        </>
      )}
    </button>
  );
}

export default function OutOfficeForm() {
  const initialState: OutOfficeActionState = {};
  const [state, formAction] = useFormState(
    createOutOfficeRequestAction,
    initialState,
  );
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [requestDate, setRequestDate] = useState(todayStr);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [requestKind, setRequestKind] = useState<"OUTING" | "LATE_ARRIVAL" | "EARLY_DEPARTURE">("OUTING");
  const [reasonType, setReasonType] = useState<"WORK" | "PERSONAL">("WORK");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewData, setReviewData] = useState({
    requestDate: "",
    startTime: "",
    endTime: "",
    requestKind: "OUTING",
    reasonType: "WORK",
    reason: "",
  });
  const formRef = useRef<HTMLFormElement>(null);
  const confirmedRef = useRef(false);
  const hasValidTimeRange =
    /^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) &&
    endTime > startTime;
  const diffHours = calculateHoursClient(startTime, endTime);
  const durationLimitApplies =
    requestKind !== "OUTING" || reasonType === "PERSONAL";
  const exceedsDurationLimit =
    durationLimitApplies && diffHours > MAX_LIMITED_OUT_OFFICE_HOURS;

  useEffect(() => {
    if (state.error) confirmedRef.current = false;
  }, [state.error]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (confirmedRef.current) {
      confirmedRef.current = false;
      return;
    }

    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setReviewData({
      requestDate: String(data.get("requestDate") || ""),
      startTime: String(data.get("startTime") || ""),
      endTime: String(data.get("endTime") || ""),
      requestKind: String(data.get("requestKind") || "OUTING"),
      reasonType: String(data.get("reasonType") || "WORK"),
      reason: String(data.get("reason") || "").trim(),
    });
    setReviewOpen(true);
  }

  function confirmSubmit() {
    confirmedRef.current = true;
    setReviewOpen(false);
    formRef.current?.requestSubmit();
  }

  function changeRequestKind(kind: "OUTING" | "LATE_ARRIVAL" | "EARLY_DEPARTURE") {
    setRequestKind(kind);
    if (kind === "LATE_ARRIVAL") {
      setStartTime("07:30");
      setEndTime("");
    } else if (kind === "EARLY_DEPARTURE") {
      setStartTime("");
      setEndTime("18:00");
    } else {
      setStartTime("");
      setEndTime("");
    }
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
            <AlertCircle className="w-4 h-4 mr-2 flex-shrink-0" />
            <span>{state.error}</span>
          </div>
        )}

        <div className="p-4 bg-amber-50/80 border border-amber-200/90 rounded-xl text-xs sm:text-sm text-amber-950 space-y-1">
          <p className="font-bold text-amber-900">Quy trình theo loại khai báo:</p>
          {requestKind === "LATE_ARRIVAL" ? (
            <p>Đi muộn chỉ để thông tin, không cần duyệt. Hệ thống gửi ghi nhận cho quản lý; giờ bắt đầu làm cố định 07:30.</p>
          ) : requestKind === "EARLY_DEPARTURE" ? (
            <p>Về sớm cần quản lý duyệt như đơn ra ngoài. Giờ kết thúc làm cố định 18:00; sau khi duyệt, Bảo vệ xác nhận thời điểm rời công ty.</p>
          ) : (
            <>
              <p>1. <strong>Xin phép:</strong> Ký và gửi đơn; chỉ ra ngoài sau khi Quản lý trực tiếp hoặc Giám đốc duyệt.</p>
              <p>2. <strong>Khi bắt đầu ra:</strong> Xuất trình đơn đã duyệt cho Bảo vệ để xác nhận giờ thực tế.</p>
              <p>3. <strong>Khi quay lại:</strong> Kế toán xác nhận bạn đã về làm việc; không cần nộp giấy xác nhận.</p>
            </>
          )}
        </div>

        <fieldset>
          <legend className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Loại khai báo</legend>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {([
              ["OUTING", "Ra ngoài"],
              ["LATE_ARRIVAL", "Đi muộn"],
              ["EARLY_DEPARTURE", "Về sớm"],
            ] as const).map(([kind, label]) => (
              <label key={kind} className={`flex items-center gap-2 rounded-xl border p-3 text-sm cursor-pointer ${requestKind === kind ? "border-[#005a3c] bg-emerald-50 font-bold text-[#005a3c]" : "border-slate-200 bg-white text-slate-700"}`}>
                <input type="radio" name="requestKind" value={kind} checked={requestKind === kind} onChange={() => changeRequestKind(kind)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label
            htmlFor="requestDate"
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
          >
            Ngày áp dụng
          </label>
          <input
            id="requestDate"
            name="requestDate"
            type="date"
            required
            value={requestDate}
            onChange={(e) => setRequestDate(e.target.value)}
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="startTime"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              {requestKind === "LATE_ARRIVAL" ? "Giờ bắt đầu làm (cố định)" : requestKind === "EARLY_DEPARTURE" ? "Giờ rời công ty" : "Giờ bắt đầu đi"}
            </label>
            <input
              id="startTime"
              name="startTime"
              type="time"
              required
              value={startTime}
              disabled={requestKind === "LATE_ARRIVAL"}
              onChange={(e) => setStartTime(e.target.value)}
              className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
            />
            {requestKind === "LATE_ARRIVAL" && <input type="hidden" name="startTime" value="07:30" />}
          </div>
          <div>
            <label
              htmlFor="endTime"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              {requestKind === "LATE_ARRIVAL" ? "Giờ đến làm" : requestKind === "EARLY_DEPARTURE" ? "Giờ kết thúc làm (cố định)" : "Giờ kết thúc dự kiến"}
            </label>
            <input
              id="endTime"
              name="endTime"
              type="time"
              required
              value={endTime}
              disabled={requestKind === "EARLY_DEPARTURE"}
              onChange={(e) => setEndTime(e.target.value)}
              className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
            />
            {requestKind === "EARLY_DEPARTURE" && <input type="hidden" name="endTime" value="18:00" />}
          </div>
        </div>

        {startTime && endTime && (
          <div className="p-3.5 bg-blue-50/80 border border-blue-200/80 rounded-xl text-xs sm:text-sm text-blue-950 flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
              <Clock className="w-4 h-4 text-blue-700" /> {requestKind === "LATE_ARRIVAL" ? "Thời gian đi muộn trong giờ làm:" : requestKind === "EARLY_DEPARTURE" ? "Thời gian về sớm trong giờ làm:" : "Thời gian ra ngoài trong giờ làm:"}
            </span>
            <span className="font-black text-sm text-blue-800">
              {diffHours > 0
                ? `${diffHours} giờ`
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
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <label
                className={`flex items-center gap-2.5 p-3.5 border rounded-xl cursor-pointer transition-all ${reasonType === "WORK" ? "bg-emerald-50 border-[#005a3c] text-[#005a3c] font-bold shadow-2xs" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}
              >
                <input
                  type="radio"
                  name="reasonType"
                  value="WORK"
                  checked={reasonType === "WORK"}
                  onChange={() => setReasonType("WORK")}
                  className="text-[#005a3c] focus:ring-[#005a3c]"
                />
                <Briefcase className="w-4 h-4 text-[#005a3c]" />
                <span>Việc công</span>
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
                <UserCheck className="w-4 h-4 text-slate-600" />
                <span>Việc riêng</span>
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
            placeholder={
              requestKind === "OUTING"
                ? "VD: Đi gặp khách hàng A tại Quận 1 / Đi giải quyết thủ tục cá nhân..."
                : requestKind === "LATE_ARRIVAL"
                  ? "Mô tả lý do đến làm muộn..."
                  : "Mô tả lý do xin về sớm..."
            }
            className="block w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005a3c] focus:border-[#005a3c]"
          ></textarea>
        </div>

        <SignatureField label="Chữ ký người làm đơn" />

        <div className="flex flex-col-reverse gap-3 pt-4 border-t border-slate-100 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/out-office"
            className="inline-flex min-h-11 items-center justify-center text-sm font-bold text-slate-600 hover:text-slate-900 sm:min-h-0 sm:justify-start"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" /> Quay lại danh sách
          </Link>
          <SubmitButton
            requestKind={requestKind}
            disabled={exceedsDurationLimit}
          />
        </div>
      </form>

      <RequestReviewModal
        open={reviewOpen}
        title="Kiểm tra đơn xin ra ngoài"
        description="Xem lại thông tin trước khi gửi đơn."
        onClose={() => setReviewOpen(false)}
        onConfirm={confirmSubmit}
        items={[
          {
            label: "Loại khai báo",
            value: reviewData.requestKind === "LATE_ARRIVAL" ? "Đi muộn (không cần duyệt)" : reviewData.requestKind === "EARLY_DEPARTURE" ? "Về sớm (cần duyệt)" : "Ra ngoài",
          },
          {
            label: "Ngày áp dụng",
            value: formatDate(reviewData.requestDate),
          },
          {
            label: "Khung giờ",
            value: `${reviewData.startTime || "—"} – ${reviewData.endTime || "—"}`,
          },
          {
            label: "Thời lượng trong giờ làm việc",
            value: `${calculateHoursClient(reviewData.startTime, reviewData.endTime)} giờ`,
            emphasis: true,
          },
          ...(reviewData.requestKind === "OUTING"
            ? [
                {
                  label: "Mục đích",
                  value:
                    reviewData.reasonType === "PERSONAL"
                      ? "Việc riêng"
                      : "Việc công",
                },
              ]
            : []),
          { label: "Nội dung lý do", value: reviewData.reason },
        ]}
      />
    </>
  );
}
