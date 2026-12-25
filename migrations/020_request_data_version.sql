-- Bộ đếm phiên bản của dữ liệu đơn (nghỉ phép + ra ngoài), dùng làm khoá cache báo cáo trang
-- tổng quan (lib/dashboard/cached-reports.ts). Mọi INSERT/UPDATE/DELETE đơn đều tăng số này.
-- Chạy trong một transaction; chạy lại nhiều lần vẫn an toàn.
--
-- PHẢI chạy trước khi triển khai code đọc bảng này, nếu không trang tổng quan sẽ lỗi.
--
-- Trigger hoãn tới lúc COMMIT (INITIALLY DEFERRED): dòng đếm chỉ bị khoá trong khoảnh khắc
-- commit và luôn là khoá lấy sau cùng, nên các lần duyệt đơn cùng lúc không chờ nhau lâu và
-- không khoá chéo. Hai bảng dùng chung MỘT dòng cũng vì lý do này.
-- TRUNCATE không kích hoạt trigger; ứng dụng không dùng TRUNCATE.
--
-- Hoàn tác (sau khi đã quay về code cũ):
--   DROP TRIGGER leave_requests_bump_version ON public.leave_requests;
--   DROP TRIGGER out_office_requests_bump_version ON public.out_office_requests;
--   DROP FUNCTION public.bump_request_data_version(); DROP TABLE public.data_versions;
BEGIN;

CREATE TABLE IF NOT EXISTS public.data_versions (
  name text PRIMARY KEY,
  version bigint NOT NULL DEFAULT 1
);

INSERT INTO public.data_versions (name) VALUES ('requests') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.bump_request_data_version()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.data_versions AS dv (name) VALUES ('requests')
  ON CONFLICT (name) DO UPDATE SET version = dv.version + 1;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS leave_requests_bump_version ON public.leave_requests;
CREATE CONSTRAINT TRIGGER leave_requests_bump_version
  AFTER INSERT OR UPDATE OR DELETE ON public.leave_requests
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.bump_request_data_version();

DROP TRIGGER IF EXISTS out_office_requests_bump_version ON public.out_office_requests;
CREATE CONSTRAINT TRIGGER out_office_requests_bump_version
  AFTER INSERT OR UPDATE OR DELETE ON public.out_office_requests
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION public.bump_request_data_version();

COMMIT;
