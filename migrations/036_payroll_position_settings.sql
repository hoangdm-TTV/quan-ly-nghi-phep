-- LG-04: Mức lương theo chức vụ trong từng phòng ban (/timesheet/payroll). Chỉ Admin xem và sửa.
-- Ưu tiên từng khoản: mức riêng của người, rồi mức của chức vụ, rồi mức chung của phòng. Bản app cũ không đọc bảng này.
-- Hoàn tác: DROP TABLE public.payroll_position_settings;
BEGIN;

CREATE TABLE IF NOT EXISTS public.payroll_position_settings (
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  -- Chức vụ đã chuẩn hóa (chữ thường, gộp khoảng trắng), xem positionKey ở lib/payroll/positions.ts.
  position text NOT NULL CHECK (position <> ''),
  effective_from date NOT NULL CHECK (EXTRACT(DAY FROM effective_from) = 1),
  -- NULL: khoản đó theo mức chung của phòng. Đơn vị: đồng.
  base_salary integer CHECK (base_salary > 0),
  responsibility_allowance integer CHECK (responsibility_allowance >= 0),
  travel_per_day integer CHECK (travel_per_day >= 0),
  meal_per_day integer CHECK (meal_per_day >= 0),
  overtime_meal_per_day integer CHECK (overtime_meal_per_day >= 0),
  insurance_salary integer CHECK (insurance_salary >= 0),
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW(),
  PRIMARY KEY (department_id, position, effective_from)
);

COMMIT;
