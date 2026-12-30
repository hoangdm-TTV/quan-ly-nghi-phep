-- HV-01: Trang "Đánh giá hành vi" (chỉ Admin xem).
-- user_activity_days: người dùng đã mở mục nào của app trong ngày nào. Mỗi mục mỗi ngày một dòng.
-- Cố ý KHÔNG lưu giờ, số lần, IP hay loại máy: loại máy + ngày + mục sẽ ghép ngược được với số liệu
-- ẩn danh ở usage_events (migration 026). Giữ 180 ngày.
-- Index trên request_change_history: trang lọc lịch sử sửa/huỷ đơn theo khoảng ngày.
-- Hoàn tác: DROP TABLE public.user_activity_days;
--           DROP INDEX public.idx_request_change_history_created;
BEGIN;

CREATE TABLE IF NOT EXISTS public.user_activity_days (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
  section text NOT NULL CHECK (section IN (
    'HOME', 'LEAVE', 'OUT_OFFICE', 'APPROVALS', 'REPORTS', 'TIMESHEET',
    'EMPLOYEES', 'HOLIDAYS', 'PROFILE', 'ADMIN'
  )),
  PRIMARY KEY (user_id, day, section)
);
CREATE INDEX IF NOT EXISTS idx_user_activity_days_day ON public.user_activity_days (day);

CREATE INDEX IF NOT EXISTS idx_request_change_history_created
  ON public.request_change_history (created_at);

COMMIT;
