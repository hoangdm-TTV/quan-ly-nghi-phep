-- Nguồn giờ chụp của ảnh Timemark (OO-PHOTO-02).
-- Ảnh mất EXIF (qua Zalo, Timemark lưu lại ảnh, ...) thì đọc giờ IN TRÊN ẢNH bằng Gemini.
-- Chạy trong một transaction; chạy lại nhiều lần vẫn an toàn.
-- Dữ liệu cũ: chỉ đánh dấu EXIF cho đơn đã có giờ chụp, không đổi giờ nào.
-- Đọc giờ in trên ảnh cho đơn cũ: node scripts/backfill-return-photo-time.js
--
-- return_photo_time_source: EXIF (metadata ảnh) | WATERMARK (chữ giờ Timemark in trên ảnh).
-- NULL = không có giờ chụp hoặc đơn cũ (đơn cũ có giờ chụp đều là EXIF).
--
-- Hoàn tác:
--   ALTER TABLE public.out_office_requests DROP COLUMN IF EXISTS return_photo_time_source;
BEGIN;

ALTER TABLE public.out_office_requests
  ADD COLUMN IF NOT EXISTS return_photo_time_source varchar(20);

ALTER TABLE public.out_office_requests
  DROP CONSTRAINT IF EXISTS out_office_requests_return_photo_time_source_check;
ALTER TABLE public.out_office_requests
  ADD CONSTRAINT out_office_requests_return_photo_time_source_check
  CHECK (return_photo_time_source IS NULL OR return_photo_time_source IN ('EXIF', 'WATERMARK'));

UPDATE public.out_office_requests
   SET return_photo_time_source = 'EXIF'
 WHERE return_photo_taken_at IS NOT NULL AND return_photo_time_source IS NULL;

COMMIT;
