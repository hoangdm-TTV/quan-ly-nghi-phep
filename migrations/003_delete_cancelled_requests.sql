-- 003_delete_cancelled_requests.sql
-- Dọn các đơn nghỉ phép / ra ngoài ở trạng thái CANCELLED còn sót lại.
-- Từ bản này, hủy đơn sẽ xóa hẳn đơn nên không phát sinh thêm đơn CANCELLED mới.
--
-- KHÔNG KHÔI PHỤC ĐƯỢC. Sao lưu trước khi chạy, ví dụ:
--   pg_dump "$DATABASE_URL" -Fc -f backup_truoc_003.dump
-- Khôi phục khi cần:
--   pg_restore --clean --if-exists -d "$DATABASE_URL" backup_truoc_003.dump
--
-- Chạy một lần, đúng database của ứng dụng:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/003_delete_cancelled_requests.sql

BEGIN;

-- Số đơn sẽ bị xóa (xem trước khi COMMIT).
SELECT 'leave_requests' AS bang, COUNT(*) AS so_don_da_huy
  FROM public.leave_requests WHERE status = 'CANCELLED'
UNION ALL
SELECT 'out_office_requests', COUNT(*)
  FROM public.out_office_requests WHERE status = 'CANCELLED';

CREATE TEMP TABLE tmp_cancelled_requests ON COMMIT DROP AS
SELECT 'LEAVE'::text AS request_type, id, '/leave/' || id::text AS url
  FROM public.leave_requests WHERE status = 'CANCELLED'
UNION ALL
SELECT 'OUT_OFFICE', id, '/out-office/' || id::text
  FROM public.out_office_requests WHERE status = 'CANCELLED';

DELETE FROM public.request_change_history h
 USING tmp_cancelled_requests c
 WHERE h.request_type = c.request_type AND h.request_id = c.id;

DELETE FROM public.approval_history h
 USING tmp_cancelled_requests c
 WHERE h.request_type = c.request_type AND h.request_id = c.id;

DELETE FROM public.reminder_dispatches r
 USING tmp_cancelled_requests c
 WHERE r.request_type = c.request_type AND r.request_id = c.id;

DELETE FROM public.notifications n
 USING tmp_cancelled_requests c
 WHERE n.url = c.url;

DELETE FROM public.leave_requests WHERE status = 'CANCELLED';
DELETE FROM public.out_office_requests WHERE status = 'CANCELLED';

-- Kiểm tra sau khi xóa: cả hai dòng phải bằng 0.
SELECT 'leave_requests' AS bang, COUNT(*) AS con_lai
  FROM public.leave_requests WHERE status = 'CANCELLED'
UNION ALL
SELECT 'out_office_requests', COUNT(*)
  FROM public.out_office_requests WHERE status = 'CANCELLED';

COMMIT;
