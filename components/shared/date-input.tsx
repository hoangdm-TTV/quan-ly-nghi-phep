"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { formatIsoDateVN, parseVNDateToIso } from "@/lib/date-time";

type Props = {
  id?: string;
  name?: string;
  /** Giá trị "yyyy-mm-dd" khi dùng dạng controlled. */
  value?: string;
  /** Giá trị ban đầu "yyyy-mm-dd" khi dùng dạng uncontrolled. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  className?: string;
  /** Class cho khung bao (vd: khoảng cách mt-1), tránh lệch biểu tượng lịch. */
  wrapperClassName?: string;
};

const INVALID_MESSAGE = "Ngày không hợp lệ, vui lòng nhập theo dạng dd/mm/yyyy.";

function maskDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Ô nhập ngày luôn hiển thị dd/mm/yyyy trên mọi trình duyệt.
 * Form vẫn nhận "yyyy-mm-dd" qua ô date ẩn (giữ nguyên required/min/max).
 */
export default function DateInput({
  id,
  name,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  min,
  max,
  className = "",
  wrapperClassName = "",
}: Props) {
  const isControlled = value !== undefined;
  const [innerIso, setInnerIso] = useState(defaultValue ?? "");
  const iso = isControlled ? value : innerIso;
  const [text, setText] = useState(() => formatIsoDateVN(iso));
  const textRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  // Đồng bộ chữ hiển thị khi giá trị bị đổi từ bên ngoài (reset, chọn lịch...).
  useEffect(() => {
    // Chỉ chạy khi iso đổi; đọc text hiện tại qua hàm cập nhật để không ghi đè lúc đang gõ.
    setText((current) =>
      iso !== parseVNDateToIso(current) ? formatIsoDateVN(iso) : current,
    );
  }, [iso]);

  useEffect(() => {
    const isPartial = text !== "" && parseVNDateToIso(text) === "";
    textRef.current?.setCustomValidity(isPartial ? INVALID_MESSAGE : "");
  }, [text]);

  function commit(nextIso: string) {
    if (nextIso === iso) return;
    if (!isControlled) setInnerIso(nextIso);
    onChange?.(nextIso);
  }

  function handleTextChange(raw: string) {
    const masked = maskDigits(raw);
    setText(masked);
    commit(parseVNDateToIso(masked));
  }

  // Máy tính: mở lịch bằng showPicker. Điện thoại: chạm thẳng vào ô date
  // trong suốt nên trình duyệt tự mở lịch; lỗi showPicker được bỏ qua.
  function openPicker() {
    const picker = pickerRef.current;
    if (!picker || disabled) return;
    try {
      picker.showPicker?.();
    } catch {
      // Bỏ qua: thao tác chạm gốc vẫn mở lịch trên thiết bị di động.
    }
  }

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        ref={textRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        maxLength={10}
        required={required}
        disabled={disabled}
        value={text}
        onChange={(event) => handleTextChange(event.target.value)}
        className={`${className} pr-10`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-center ${
          disabled ? "text-slate-300" : "text-slate-400"
        }`}
      >
        <CalendarDays className="h-4 w-4" />
      </span>
      <input
        ref={pickerRef}
        type="date"
        name={name}
        value={iso}
        min={min || undefined}
        max={max || undefined}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-label="Chọn ngày trên lịch"
        onClick={openPicker}
        onChange={(event) => commit(event.target.value)}
        className="absolute inset-y-0 right-0 h-full w-10 cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"
      />
    </div>
  );
}
