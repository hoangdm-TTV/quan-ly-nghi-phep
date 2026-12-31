/** Thời hạn giữ ảnh và bản thông báo xin đồng ý. Dùng được cả ở server và client. */

/** Ảnh của ngày chấm đủ: lương trả chậm khoảng 2 tháng nên phải còn ảnh để đối chiếu. */
export const ROUTINE_PHOTO_MONTHS = 6;

/**
 * Ảnh có thể phải đưa ra khi khiếu nại (ngày bị trừ hoặc sửa giờ công, ảnh xác nhận đã về): lương trả chậm khoảng 2 tháng,
 * người lao động được kiện trong 1 năm từ ngày phát hiện (Điều 190 Bộ luật Lao động), thêm vài tháng dự phòng.
 */
export const EVIDENCE_PHOTO_MONTHS = 18;

/** Đổi điều gì trong thông báo (thu thập gì, ai xem, giữ bao lâu, gửi đi đâu) thì tăng số này để hỏi lại mọi người. */
export const PHOTO_NOTICE_VERSION = 1;

export const CONSENT_REQUIRED =
  "Bạn chưa đồng ý cho dùng ảnh và vị trí. Hãy tải lại trang, đọc thông báo rồi bấm Tôi đồng ý.";
