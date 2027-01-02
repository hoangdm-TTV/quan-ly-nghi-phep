-- LG-02: Mức lương riêng từng người và hệ số tính lương từng phòng (/timesheet/payroll). Chỉ Admin xem và sửa.
-- Bản app cũ không đọc hai bảng này.
-- Hoàn tác: DROP TABLE public.payroll_user_settings; DROP TABLE public.payroll_rates;
BEGIN;

-- NULL: khoản đó theo mức chung của phòng (payroll_settings). Đơn vị: đồng.
CREATE TABLE IF NOT EXISTS public.payroll_user_settings (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  base_salary integer CHECK (base_salary > 0),
  responsibility_allowance integer CHECK (responsibility_allowance >= 0),
  travel_per_day integer CHECK (travel_per_day >= 0),
  meal_per_day integer CHECK (meal_per_day >= 0),
  overtime_meal_per_day integer CHECK (overtime_meal_per_day >= 0),
  insurance_salary integer CHECK (insurance_salary >= 0),
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW()
);

-- Không có dòng: dùng hệ số mặc định trong lib/payroll/settings.ts.
CREATE TABLE IF NOT EXISTS public.payroll_rates (
  department_id uuid PRIMARY KEY REFERENCES public.departments(id) ON DELETE CASCADE,
  -- Hệ số nhân với đơn giá giờ hành chính.
  night numeric(5,2) NOT NULL CHECK (night >= 0),
  overtime numeric(5,2) NOT NULL CHECK (overtime >= 0),
  night_overtime numeric(5,2) NOT NULL CHECK (night_overtime >= 0),
  sunday numeric(5,2) NOT NULL CHECK (sunday >= 0),
  sunday_night numeric(5,2) NOT NULL CHECK (sunday_night >= 0),
  holiday numeric(5,2) NOT NULL CHECK (holiday >= 0),
  holiday_night numeric(5,2) NOT NULL CHECK (holiday_night >= 0),
  -- Phần trăm trên mức lương đóng BHXH.
  insurance_percent numeric(5,2) NOT NULL CHECK (insurance_percent BETWEEN 0 AND 100),
  union_percent numeric(5,2) NOT NULL CHECK (union_percent BETWEEN 0 AND 100),
  -- Đơn vị: đồng.
  diligence_bonus integer NOT NULL CHECK (diligence_bonus >= 0),
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW()
);

COMMIT;
