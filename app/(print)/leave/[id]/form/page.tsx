import { notFound, redirect } from "next/navigation";
import { requireAuth, canAccessUserData } from "@/lib/auth/permissions";
import { getLeaveRequestById } from "@/lib/leave/queries";
import { getSafeUserById } from "@/lib/db/queries/users";
import { getRoleLabel } from "@/lib/auth/role-labels";
import { getRequestSignatures } from "@/lib/signatures/server";
import { formatLeavePeriod } from "@/lib/leave/day-part";
import {
  DocumentLine,
  DocumentSheet,
  SignatureBlock,
  vnDateParts,
} from "@/components/documents/document-sheet";

export const metadata = { title: "Đơn xin nghỉ phép" };
export const dynamic = "force-dynamic";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const APPROVER_SLOTS = [
  { role: "LEAD", title: "Trưởng phòng" },
  { role: "DIRECTOR", title: "Giám đốc" },
] as const;

function formatDay(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export default async function LeaveFormPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const currentUser = await requireAuth();
  if (!uuidPattern.test(params.id)) notFound();
  const request = await getLeaveRequestById(params.id);
  if (!request) notFound();
  const applicant = await getSafeUserById(request.employee_id);
  if (!applicant) notFound();
  if (
    currentUser.id !== request.employee_id &&
    !canAccessUserData(currentUser, applicant)
  ) {
    redirect("/leave");
  }

  const signatures = await getRequestSignatures("LEAVE", request.id);
  const workplace = [request.department_name, request.team_name]
    .filter(Boolean)
    .join(" – ");
  const signedDate = vnDateParts(
    signatures.APPLICANT?.signed_at || request.created_at,
  );
  const duration = String(request.duration_days).replace(".", ",");
  // Mỗi cấp đã duyệt có một dấu riêng, theo thứ tự Trưởng phòng → Giám đốc
  const approverSlots = APPROVER_SLOTS.filter((slot) => signatures[slot.role]);

  const status =
    request.status === "COMPLETED" || request.status === "WAITING_FOR_DOC"
      ? { note: "Đã được duyệt", tone: "ok" as const }
      : request.status === "REJECTED"
        ? { note: "Bị từ chối", tone: "bad" as const }
        : { note: "Đang chờ duyệt", tone: "pending" as const };

  return (
    <DocumentSheet
      backHref={`/leave/${request.id}`}
      statusNote={status.note}
      statusTone={status.tone}
    >
      <header className="text-center">
        <p className="text-base">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</p>
        <p>Độc lập – Tự do – Hạnh phúc</p>
        <div className="mx-auto mt-2 w-40 border-t border-black" />
        <h1 className="mt-6 text-lg font-bold">ĐƠN XIN NGHỈ PHÉP</h1>
        <p className="mt-2">Kính gửi: – Ban Giám Đốc Công Ty</p>
      </header>

      <section className="mt-6">
        <DocumentLine label="Tên tôi là:" value={request.employee_name} />
        <DocumentLine
          label="Chức vụ:"
          value={applicant.position || getRoleLabel(applicant.role)}
        />
        <DocumentLine label="Hiện công tác tại:" value={workplace} />
        <p className="mt-3 break-words text-justify">
          Kính đề nghị Ban giám đốc công ty/ Ban giám đốc cơ quan, Trưởng Phòng
          HC-NS và Trưởng bộ phận{" "}
          {request.department_name ? (
            <strong>{request.department_name}</strong>
          ) : (
            "........"
          )}{" "}
          cho tôi nghỉ{" "}
          <strong className="whitespace-pre-wrap">
            {request.reason || "phép"}
          </strong>
        </p>
        <p className="mt-3">
          Thời gian nghỉ: <strong>{duration}</strong> ngày (Từ ngày{" "}
          <strong>{formatDay(request.start_date)}</strong> đến ngày{" "}
          <strong>{formatDay(request.end_date)}</strong>)
        </p>
        <p className="mt-2">
          Buổi nghỉ:{" "}
          <strong>
            {formatLeavePeriod(
              request.start_date,
              request.end_date,
              request.start_day_part,
              request.end_day_part,
            )}
          </strong>
        </p>
        <DocumentLine
          label="Điện thoại liên hệ khi cần:"
          value={request.contact_phone || "—"}
        />
        <p className="mt-3">Rất mong Ban Giám Đốc xem xét và chấp thuận.</p>
        <p className="mt-3">Xin trân trọng cảm ơn!</p>
      </section>

      <p className="mt-6 text-right font-bold italic">
        Bắc Ninh, Ngày {signedDate.day} tháng {signedDate.month} năm{" "}
        {signedDate.year}
      </p>

      <section className="mt-3 grid grid-cols-2 items-center gap-4 break-inside-avoid">
        {/* Cột trái: dấu duyệt từng cấp xếp trên – dưới; cột phải: người làm đơn. */}
        <div className="flex flex-col gap-6">
          {approverSlots.length > 0 ? (
            approverSlots.map((slot) => (
              <SignatureBlock
                key={slot.role}
                title={slot.title}
                signature={signatures[slot.role]}
              />
            ))
          ) : (
            <SignatureBlock title="Trưởng phòng" />
          )}
        </div>
        <SignatureBlock
          title="Người làm đơn"
          signature={signatures.APPLICANT}
          fallbackName={request.employee_name}
        />
      </section>
    </DocumentSheet>
  );
}
