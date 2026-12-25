import NotFoundMessage from "@/components/shared/not-found-message";

export const metadata = { title: "Không tìm thấy trang" };

// Đường dẫn không tồn tại và notFound() ở các trang ngoài dashboard (trang in).
export default function NotFound() {
  return (
    <main>
      <NotFoundMessage
        title="Không tìm thấy trang"
        description="Đường dẫn không đúng, hoặc nội dung này đã bị xoá."
      />
    </main>
  );
}
