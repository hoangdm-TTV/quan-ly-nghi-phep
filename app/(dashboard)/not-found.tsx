import NotFoundMessage from "@/components/shared/not-found-message";

// notFound() trong một trang dashboard: giữ nguyên menu/header.
export default function DashboardNotFound() {
  return (
    <NotFoundMessage
      title="Không tìm thấy nội dung"
      description="Đơn hoặc trang này không tồn tại, hoặc đã bị xoá. Hãy kiểm tra lại đường dẫn."
    />
  );
}
