"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { rankByName } from "@/lib/search/name-search";
import EmptyState from "@/components/shared/empty-state";

type Props = {
  id: string;
  /** Tên field ẩn gửi lên URL (mặc định `employeeId`). */
  name?: string;
  users: Array<{ id: string; full_name: string }>;
  value: string;
  onChange: (employeeId: string) => void;
  className: string;
  placeholder?: string;
};

/**
 * Ô chọn nhân viên có gõ tìm: tìm theo cả họ tên (không dấu, bất kỳ vị trí),
 * dùng được phím ↑/↓/Enter/Esc. Để trống = tất cả nhân viên.
 */
export default function EmployeeCombobox({
  id,
  name = "employeeId",
  users,
  value,
  onChange,
  className,
  placeholder = "Gõ tên nhân viên...",
}: Props) {
  const selectedName = users.find((item) => item.id === value)?.full_name ?? "";
  const [search, setSearch] = useState(selectedName);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  // Giá trị bị đổi từ ngoài (vd. đổi phòng ban xoá nhân viên) → đồng bộ chữ.
  useEffect(() => {
    setSearch(selectedName);
  }, [selectedName]);

  // Đang hiện đúng tên đã chọn → coi như chưa gõ gì (hiện cả danh sách).
  const query = search === selectedName ? "" : search;
  const matches = useMemo(
    () => rankByName(users, query, (item) => item.full_name),
    [users, query],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const choose = (item: { id: string; full_name: string } | null) => {
    setSearch(item?.full_name ?? "");
    setOpen(false);
    if ((item?.id ?? "") !== value) onChange(item?.id ?? "");
  };

  const listId = `${id}-options`;

  return (
    <div className="relative min-w-0">
      <input type="hidden" name={name} value={value} />
      <input
        id={id}
        type="search"
        value={search}
        onChange={(event) => {
          const next = event.target.value;
          setSearch(next);
          setOpen(true);
          // Xoá trắng ô thì quay về "Tất cả nhân viên".
          if (!next.trim() && value) choose(null);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() =>
          window.setTimeout(() => {
            setOpen(false);
            // Gõ dở mà không chọn → trả lại tên đang lọc.
            setSearch((current) => (current.trim() ? selectedName : current));
          }, 150)
        }
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((i) => Math.min(i + 1, matches.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((i) => Math.max(i - 1, 0));
          } else if (event.key === "Enter") {
            event.preventDefault();
            if (open && matches[activeIndex]) choose(matches[activeIndex]);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && matches[activeIndex] ? `${listId}-${activeIndex}` : undefined
        }
        placeholder={placeholder}
        className={className}
      />
      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          // Bấm/kéo thanh cuộn không được làm ô nhập mất focus (mất focus là danh sách đóng).
          onMouseDown={(event) => event.preventDefault()}
          className="absolute left-0 right-0 z-20 mt-1 max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white shadow-lg"
        >
          {value && !query && (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(null)}
              className="block min-h-11 mouse:min-h-10 w-full border-b border-slate-100 px-3 py-2 text-left text-sm font-semibold text-brand hover:bg-emerald-50"
            >
              Tất cả nhân viên
            </button>
          )}
          {matches.length > 0 ? (
            matches.map((item, index) => (
              <button
                key={item.id}
                id={`${listId}-${index}`}
                data-index={index}
                type="button"
                role="option"
                aria-selected={item.id === value}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(item)}
                className={`block min-h-11 mouse:min-h-10 w-full border-b border-slate-100 px-3 py-2 text-left text-sm text-slate-800 last:border-0 ${
                  index === activeIndex ? "bg-emerald-50" : ""
                } ${item.id === value ? "font-bold" : ""}`}
              >
                {item.full_name}
              </button>
            ))
          ) : (
            <EmptyState variant="inline" title="Không tìm thấy nhân viên phù hợp." className="px-3 py-2 text-left" />
          )}
        </div>
      )}
    </div>
  );
}
