-- Bổ sung khoá ngoại còn thiếu và index cho các truy vấn danh sách/lịch sử/thông báo.
-- Chạy trong một transaction; chạy lại nhiều lần vẫn an toàn.
--
-- KHOÁ KHI CHẠY: CREATE INDEX thường chạy được trong transaction nhưng chặn GHI vào bảng cho
-- tới khi COMMIT. Bảng lớn, không muốn chặn: CREATE INDEX CONCURRENTLY KHÔNG chạy được trong
-- transaction (nên không đặt trong file này). Hãy chạy tay TRƯỚC, từng câu một bằng psql, giữ
-- đúng tên index bên dưới; sau đó npm run migrate sẽ bỏ qua index đã có. Ví dụ:
--   CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_url ON public.notifications (url);
-- Nếu CONCURRENTLY bị ngắt giữa chừng, index hỏng vẫn giữ tên và làm IF NOT EXISTS bỏ qua.
-- Kiểm tra, có dòng nào thì DROP INDEX rồi tạo lại:
--   SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
--
-- Hoàn tác: DROP INDEX các index bên dưới;
--   ALTER TABLE public.out_office_requests
--     DROP CONSTRAINT IF EXISTS out_office_requests_departure_confirmed_by_fkey;
BEGIN;

-- departure_confirmed_by -> users(id) ON DELETE SET NULL.
-- DB tạo từ 000 đã có sẵn cột nên ADD COLUMN IF NOT EXISTS ... REFERENCES của 007 bị bỏ qua cả
-- khoá ngoại. DB cũ được 007 thêm cột thì có khoá ngoại nhưng không có ON DELETE SET NULL.
DO $$
DECLARE
  fk record;
  has_correct_fk boolean := false;
  orphan_count bigint;
BEGIN
  FOR fk IN
    SELECT con.conname, con.confdeltype
      FROM pg_constraint con
      JOIN pg_attribute att
        ON att.attrelid = con.conrelid AND con.conkey = ARRAY[att.attnum]
     WHERE con.conrelid = 'public.out_office_requests'::regclass
       AND con.confrelid = 'public.users'::regclass
       AND con.contype = 'f'
       AND att.attname = 'departure_confirmed_by'
  LOOP
    IF fk.confdeltype = 'n' THEN
      has_correct_fk := true;
    ELSE
      EXECUTE format('ALTER TABLE public.out_office_requests DROP CONSTRAINT %I', fk.conname);
    END IF;
  END LOOP;

  IF NOT has_correct_fk THEN
    -- Người xác nhận đã bị xoá khi chưa có khoá ngoại: để NULL, đúng như ON DELETE SET NULL,
    -- nếu không ADD CONSTRAINT sẽ thất bại. Giờ rời công ty (actual_departure_at) giữ nguyên.
    UPDATE public.out_office_requests o
       SET departure_confirmed_by = NULL
     WHERE o.departure_confirmed_by IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = o.departure_confirmed_by);
    GET DIAGNOSTICS orphan_count = ROW_COUNT;
    IF orphan_count > 0 THEN
      RAISE NOTICE 'Đã đặt NULL departure_confirmed_by cho % đơn trỏ tới người dùng không còn tồn tại.', orphan_count;
    END IF;

    ALTER TABLE public.out_office_requests
      ADD CONSTRAINT out_office_requests_departure_confirmed_by_fkey
      FOREIGN KEY (departure_confirmed_by) REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_out_office_request_date
  ON public.out_office_requests (request_date);
CREATE INDEX IF NOT EXISTS idx_leave_requests_updated
  ON public.leave_requests (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_out_office_updated
  ON public.out_office_requests (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_history_type_request
  ON public.approval_history (request_type, request_id);
CREATE INDEX IF NOT EXISTS idx_approval_history_created
  ON public.approval_history (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_url
  ON public.notifications (url);
CREATE INDEX IF NOT EXISTS idx_users_manager
  ON public.users (manager_id);

COMMIT;
