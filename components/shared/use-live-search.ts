"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { usePathname, useRouter } from "next/navigation";

const TYPING_PAUSE_MS = 250;

/**
 * Ô tìm `q` của form lọc: ngừng gõ là lọc, không mất con trỏ và không mất bộ lọc khác.
 * Gọi `markSubmitted` trong onSubmit của form. `checkboxName`: ô tích trong form (bỏ tích thì
 * không có trong FormData nên phải xoá riêng khỏi URL).
 */
export function useLiveSearch(q: string, formRef: RefObject<HTMLFormElement | null>, checkboxName?: string) {
  const router = useRouter();
  const pathname = usePathname();
  const [search, setSearch] = useState(q);
  const lastSubmittedSearch = useRef(q);

  // q đổi từ ngoài (Back/Forward, Xóa lọc) thì cập nhật ô tìm; q do chính ô này gửi
  // thì giữ nguyên để không ghi đè chữ đang gõ.
  useEffect(() => {
    if (q === lastSubmittedSearch.current) return;
    lastSubmittedSearch.current = q;
    setSearch(q);
  }, [q]);

  useEffect(() => {
    const normalizedSearch = search.trim();
    if (normalizedSearch === lastSubmittedSearch.current) return;

    const timeout = window.setTimeout(() => {
      // Form vừa được gửi (Enter, đổi bộ lọc) đã kèm từ khoá này.
      if (normalizedSearch === lastSubmittedSearch.current) return;
      lastSubmittedSearch.current = normalizedSearch;
      const params = new URLSearchParams(window.location.search);
      params.delete("page");
      if (checkboxName) params.delete(checkboxName);
      // Lấy giá trị trên form vì URL có thể chưa kịp đổi theo bộ lọc vừa chọn.
      new FormData(formRef.current ?? undefined).forEach((value, name) => {
        const text = String(value).trim();
        if (text) params.set(name, text);
        else params.delete(name);
      });
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, TYPING_PAUSE_MS);

    return () => window.clearTimeout(timeout);
  }, [checkboxName, formRef, pathname, router, search]);

  const markSubmitted = () => {
    lastSubmittedSearch.current = search.trim();
  };
  return { search, setSearch, markSubmitted };
}
