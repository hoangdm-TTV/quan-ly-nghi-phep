import { notFound, redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/permissions";
import {
  getOutOfficeRequestById,
  getOutOfficeViewAccess,
} from "@/lib/out-office/queries";
import { getSafeUserById } from "@/lib/db/queries/users";
import { getRoleLabel } from "@/lib/auth/role-labels";
import { getRequestSignatures } from "@/lib/signatures/server";
import {
  DocumentLine,
  DocumentSheet,
  SignatureBlock,
  vnDateParts,
} from "@/components/documents/document-sheet";

export const metadata = { title: "Giấy xin phép ra ngoài" };
export const dynamic = "force-dynamic";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function TimeLine({
  label,
  time,
  date,
}: {
  label: string;
  time: string;
  date: string;
}) {
  const [hours, minutes] = time.split(":");
  const [year, month, day] = date.split("-");
  return (
    <p className="mt-3">
      {label} <strong>{hours}</strong> giờ <strong>{minutes}</strong> phút, ngày{" "}
      <strong>{day}</strong> tháng <strong>{month}</strong> năm{" "}
      <strong>{year}</strong>
    </p>
  );
}

function SignedPlaceDate({ value }: { value?: Date }) {
  if (!value) return <p className="mt-1 text-sm">Bắc Ninh, ......./......./.......</p>;
  const { day, month, year } = vnDateParts(value);
  return (
    <p className="mt-1 text-sm">
      Bắc Ninh, {day}/{month}/{year}
    </p>
  );
}

export default async function OutOfficeFormPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const currentUser = await requireAuth();
  if (!uuidPattern.test(params.id)) notFound();
  const request = await getOutOfficeRequestById(params.id);
  if (!request) notFound();
  const applicant = await getSafeUserById(request.employee_id);
  if (!applicant) notFound();
  const { canView } = await getOutOfficeViewAccess(currentUser, request, applicant);
  if (!canView) {
    redirect("/out-office");
  }

  const signatures = await getRequestSignatures("OUT_OFFICE", request.id);
  const approverSignature =
    signatures.ADMIN || signatures.DIRECTOR || signatures.LEAD;
  const department = [request.department_name, request.team_name]
    .filter(Boolean)
    .join(" – ");
  const totalMinutes = Math.max(
    0,
    toMinutes(request.end_time) - toMinutes(request.start_time),
  );
  const totalText =
    `${Math.floor(totalMinutes / 60)} giờ` +
    (totalMinutes % 60 ? ` ${totalMinutes % 60} phút` : "");
  const reasonPrefix =
    request.request_kind === "OUTING"
      ? request.reason_type === "WORK"
        ? "Việc công"
        : "Việc riêng"
      : "";

  const status =
    request.status === "RECORDED"
      ? { note: "Đã ghi nhận – không cần duyệt", tone: "ok" as const }
      : request.status === "APPROVED" || request.status === "COMPLETED"
      ? { note: "Đã được duyệt", tone: "ok" as const }
      : request.status === "REJECTED"
        ? { note: "Bị từ chối", tone: "bad" as const }
        : { note: "Chưa được duyệt", tone: "pending" as const };

  return (
    <DocumentSheet
      backHref={`/out-office/${request.id}`}
      statusNote={status.note}
      statusTone={status.tone}
    >
      <header className="text-center">
        <p className="text-base font-bold">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
        <p className="font-bold">Độc lập – Tự do – Hạnh phúc</p>
        <h1 className="mt-4 text-lg font-bold">
          {request.request_kind === "LATE_ARRIVAL" ? "KHAI BÁO ĐI MUỘN" : request.request_kind === "EARLY_DEPARTURE" ? "ĐƠN XIN VỀ SỚM" : "GIẤY XIN PHÉP RA NGOÀI TRONG GIỜ LÀM VIỆC"}
        </h1>
      </header>

      <section className="mt-5">
        <p className="italic">Kính gửi:</p>
        <p className="mt-2">
          Ban Giám đốc CÔNG TY TNHH ĐÀO TẠO NGOẠI NGỮ VÀ TIN HỌC TRI THỨC VIỆT
        </p>
        <div className="sm:flex sm:gap-8">
          <DocumentLine label="Tôi tên là:" value={request.employee_name} />
          <DocumentLine
            label="Chức vụ:"
            value={applicant.position || getRoleLabel(applicant.role)}
          />
        </div>
        <DocumentLine label="Bộ phận:" value={department} />
        <p className="mt-3">
          {request.request_kind === "LATE_ARRIVAL" ? "Tôi khai báo đến làm muộn với lý do:" : request.request_kind === "EARLY_DEPARTURE" ? "Tôi xin phép về sớm với lý do:" : "Nay tôi làm đơn này kính xin phép được ra ngoài trong giờ làm việc với lý do:"}
        </p>
        <p className="mt-2 whitespace-pre-wrap break-words font-bold">
          {reasonPrefix ? `${reasonPrefix} – ` : ""}
          {request.reason || ""}
        </p>
        <TimeLine
          label={request.request_kind === "LATE_ARRIVAL" ? "Giờ bắt đầu làm cố định:" : request.request_kind === "EARLY_DEPARTURE" ? "Giờ rời công ty:" : "Thời gian ra ngoài: từ"}
          time={request.start_time}
          date={request.request_date}
        />
        <TimeLine
          label={request.request_kind === "LATE_ARRIVAL" ? "Giờ đến làm:" : request.request_kind === "EARLY_DEPARTURE" ? "Giờ kết thúc làm cố định:" : "Thời gian trở lại làm việc:"}
          time={request.end_time}
          date={request.request_date}
        />
        <p className="mt-3">
          {request.request_kind === "LATE_ARRIVAL" ? "Thời gian đi muộn trong giờ làm:" : request.request_kind === "EARLY_DEPARTURE" ? "Thời gian về sớm trong giờ làm:" : "Tổng thời gian xin ra ngoài trong giờ làm:"} <strong>{totalText}</strong>
        </p>
        <p className="mt-3">Tôi xin cam kết:</p>
        <p className="mt-2">Hoàn thành đầy đủ công việc được giao trong ngày.</p>
        <p className="mt-2">
          Chịu trách nhiệm nếu việc ra ngoài làm ảnh hưởng đến tiến độ công
          việc.
        </p>
        <p className="mt-2">
          Kính mong Ban Giám đốc và Trưởng bộ phận xem xét, chấp thuận.
        </p>
      </section>

      <section className="mt-8 flex items-start gap-4 break-inside-avoid">
        <SignatureBlock
          title="Bộ phận phụ trách đơn"
          signature={approverSignature}
          note={<SignedPlaceDate value={approverSignature?.signed_at} />}
        />
        <SignatureBlock
          title="Người làm đơn"
          signature={signatures.APPLICANT}
          fallbackName={request.employee_name}
          note={
            <>
              <SignedPlaceDate value={signatures.APPLICANT?.signed_at} />
              <p className="mt-1 text-sm">
                {request.request_kind === "LATE_ARRIVAL"
                  ? "(Khai báo để quản lý nắm thông tin; không cần phê duyệt)"
                  : request.request_kind === "EARLY_DEPARTURE"
                    ? "(Xuất trình bản đã được phê duyệt cho Bảo vệ khi rời công ty)"
                    : "(Xuất trình bản đã được phê duyệt cho Bảo vệ trước khi ra khỏi công ty)"}
              </p>
            </>
          }
        />
      </section>
    </DocumentSheet>
  );
}
