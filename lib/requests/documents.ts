/** Quy tắc tải giấy tờ đã nộp, dùng chung cho đơn nghỉ phép và đơn ra ngoài. */
export const DOCUMENT_MIME_TYPES = new Set(["application/pdf", "image/png", "image/jpeg"]);

/** Đơn đã huỷ vẫn giữ lại để đối chiếu nên vẫn tải được giấy đã nộp (như ảnh xác nhận về). */
export const DOCUMENT_DOWNLOAD_STATUSES = ["COMPLETED", "CANCELLED"];
