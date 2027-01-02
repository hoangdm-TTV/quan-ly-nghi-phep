-- LG-01: Mức lương dùng để tính Bảng lương (/timesheet/payroll), mỗi phòng ban một mức chung. Chỉ Admin xem và sửa.
-- Không ghi số tiền vào file này: Admin nhập trên web. Bản app cũ không đọc bảng này.
-- Hoàn tác: DROP TABLE public.payroll_settings;
BEGIN;

CREATE TABLE IF NOT EXISTS public.payroll_settings (
  department_id uuid PRIMARY KEY REFERENCES public.departments(id) ON DELETE CASCADE,
  -- Đơn vị: đồng.
  base_salary integer NOT NULL CHECK (base_salary > 0),
  -- Phụ cấp trách nhiệm khi đủ công cả tháng.
  responsibility_allowance integer NOT NULL CHECK (responsibility_allowance >= 0),
  travel_per_day integer NOT NULL CHECK (travel_per_day >= 0),
  meal_per_day integer NOT NULL CHECK (meal_per_day >= 0),
  -- Tiền ăn thêm của ngày có tăng ca.
  overtime_meal_per_day integer NOT NULL CHECK (overtime_meal_per_day >= 0),
  -- Mức lương đóng BHXH và công đoàn.
  insurance_salary integer NOT NULL CHECK (insurance_salary >= 0),
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW()
);

COMMIT;
