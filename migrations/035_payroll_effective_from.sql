-- LG-03: Mức lương chung, mức riêng và hệ số áp dụng từ tháng nào; mỗi tháng lấy bản gần nhất từ tháng đó trở về trước.
-- Dữ liệu đang có thành bản "Từ đầu" (2000-01-01), số tiền các tháng không đổi.
-- Bản app cũ vẫn đọc được nhưng không lưu được mức lương cho tới khi cập nhật app.
-- Hoàn tác: xóa các bản có effective_from > 2000-01-01, bỏ cột effective_from rồi đặt lại khóa chính một cột.
BEGIN;

ALTER TABLE public.payroll_settings
  ADD COLUMN effective_from date NOT NULL DEFAULT '2000-01-01' CHECK (EXTRACT(DAY FROM effective_from) = 1),
  DROP CONSTRAINT payroll_settings_pkey,
  ADD PRIMARY KEY (department_id, effective_from);

ALTER TABLE public.payroll_rates
  ADD COLUMN effective_from date NOT NULL DEFAULT '2000-01-01' CHECK (EXTRACT(DAY FROM effective_from) = 1),
  DROP CONSTRAINT payroll_rates_pkey,
  ADD PRIMARY KEY (department_id, effective_from);

ALTER TABLE public.payroll_user_settings
  ADD COLUMN effective_from date NOT NULL DEFAULT '2000-01-01' CHECK (EXTRACT(DAY FROM effective_from) = 1),
  DROP CONSTRAINT payroll_user_settings_pkey,
  ADD PRIMARY KEY (user_id, effective_from);

COMMIT;
