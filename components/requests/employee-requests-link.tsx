import Link from "next/link";

/** Đường dẫn tới danh sách đơn (cùng loại) của một nhân viên. */
export function employeeRequestsHref(
  kind: "leave" | "out-office",
  employeeId: string,
) {
  const params = new URLSearchParams({ tab: "scope", employeeId });
  return `/${kind}?${params.toString()}`;
}

/** Danh sách nhân viên (không trùng, xếp theo tên) từ các đơn — làm lựa chọn bộ lọc. */
export function uniqueEmployees(
  rows: Array<{ employee_id: string; employee_name: string }>,
) {
  const map = new Map<string, string>();
  for (const row of rows) map.set(row.employee_id, row.employee_name);
  return Array.from(map, ([id, full_name]) => ({ id, full_name })).sort((a, b) =>
    a.full_name.localeCompare(b.full_name, "vi"),
  );
}

/**
 * Tên nhân viên bấm được → mở tất cả đơn của người đó.
 * Không có quyền xem đơn người khác (`enabled=false`) thì hiện chữ thường.
 */
export default function EmployeeRequestsLink({
  kind,
  employeeId,
  name,
  enabled,
  className = "",
}: {
  kind: "leave" | "out-office";
  employeeId: string;
  name: string;
  enabled: boolean;
  className?: string;
}) {
  if (!enabled) return <span className={className}>{name}</span>;
  return (
    <Link
      href={employeeRequestsHref(kind, employeeId)}
      title={`Xem tất cả đơn của ${name}`}
      className={`${className} relative rounded-sm after:absolute after:-inset-x-1 after:-inset-y-3 mouse:after:hidden underline-offset-2 hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600`}
    >
      {name}
    </Link>
  );
}
