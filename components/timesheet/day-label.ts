import { isClockTime, symbolOf } from "@/lib/timesheet/cells";

export const SHIFT_NAMES = ["Ca ngày", "Tăng ca ngày", "Ca đêm", "Tăng ca đêm"];

export function valueClass(value: string) {
  if (isClockTime(value) || /^\d/.test(value) && !value.includes("/")) return "text-slate-900";
  const symbol = symbolOf(value);
  if (symbol.endsWith("KP")) return "text-rose-700";
  if (symbol === "NL") return "text-brand";
  if (symbol.endsWith("P")) return "text-blue-700";
  return "text-amber-800";
}

/**
 * Nhãn ngắn trong ô ngày: "8", "+3" (tăng ca), "Đ 8" (đêm), "Đ +2" (tăng ca đêm).
 * Ký hiệu nghỉ ("1/2P") hay được ghi nhờ ở dòng Ca đêm nên không thêm "Đ".
 */
export function shortLabel(value: string, shift: number) {
  if (!isClockTime(value) && !/^\d+(\.\d+)?$/.test(value)) return value;
  const overtime = shift % 2 === 1 && /^\d+(\.\d+)?$/.test(value) ? "+" : "";
  return `${shift >= 2 ? "Đ " : ""}${overtime}${value.replace(".", ",")}`;
}
