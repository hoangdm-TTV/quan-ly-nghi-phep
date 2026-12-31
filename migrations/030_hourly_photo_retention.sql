-- BCC-20: Tự xóa ảnh chấm công theo giờ sau 6 tháng (lib/hourly-checks/photo-cleanup.ts).
-- Chỉ xóa ảnh (photo_data = NULL); giờ chấm, vị trí và mã ảnh giữ nguyên nên giờ công không đổi.
-- Hoàn tác (chỉ được khi chưa có ảnh nào bị xóa): ALTER TABLE public.hourly_checks ALTER COLUMN photo_data SET NOT NULL;
BEGIN;

ALTER TABLE public.hourly_checks ALTER COLUMN photo_data DROP NOT NULL;

COMMIT;
