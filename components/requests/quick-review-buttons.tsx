import QuickApproveButton from "@/components/requests/quick-approve-button";
import QuickRejectButton from "@/components/requests/quick-reject-button";

/** Cặp nút Duyệt / Từ chối nhanh trong danh sách đơn. */
export default function QuickReviewButtons(props: {
  requestType: "LEAVE" | "OUT_OFFICE";
  requestId: string;
  employeeName: string;
}) {
  return (
    <>
      <QuickApproveButton {...props} />
      <QuickRejectButton {...props} />
    </>
  );
}
