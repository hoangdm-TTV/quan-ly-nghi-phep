import { revalidatePath } from "next/cache";

/** Đơn đã duyệt bị huỷ/đổi: cập nhật cả hàng đợi duyệt và hàng đợi của Bảo vệ. */
export function revalidateChangedOutOffice(requestId: string): void {
  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office");
  revalidatePath("/approvals/out-office/departures");
  revalidatePath("/");
}

/** Nhân viên đã về: đơn rời hàng đợi chờ xác nhận về. */
export function revalidateReturnedOutOffice(requestId: string): void {
  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office/returns");
  revalidatePath("/approvals/out-office");
  revalidatePath("/");
}
