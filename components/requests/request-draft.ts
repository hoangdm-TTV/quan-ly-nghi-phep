"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Nháp đơn chỉ lưu trên máy người dùng (localStorage), tách theo tài khoản, không gồm chữ ký. */
const STORAGE_PREFIX = "request-draft:";
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

type Values = Record<string, string>;

export function requestDraftKey(userId: string, form: string) {
  return `${STORAGE_PREFIX}${userId}:${form}`;
}

export function loadRequestDraft(key: string, now = Date.now()): Values | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (!saved || typeof saved.savedAt !== "number" || typeof saved.values !== "object") return null;
    if (now - saved.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return Object.fromEntries(
      Object.entries(saved.values ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return null;
  }
}

export function clearRequestDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Trình duyệt chặn bộ nhớ: không có nháp để xoá.
  }
}

/** Gọi khi bấm Đăng xuất. Hết phiên thì giữ nháp để đăng nhập lại làm tiếp. */
export function clearAllRequestDrafts() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Như trên.
  }
}

/** Tự lưu `values` khi đổi và nạp lại nháp khi mở form. */
export function useRequestDraft(
  key: string,
  values: Values,
  /** false: form chưa có gì đáng giữ, xoá nháp cũ. */
  isDirty: boolean,
  apply: (draft: Values) => void,
) {
  const [ready, setReady] = useState(false);
  const [restored, setRestored] = useState(false);
  const applyRef = useRef(apply);
  const serialized = JSON.stringify(values);

  // Đọc sau khi hiện trang vì máy chủ không có localStorage.
  useEffect(() => {
    const draft = loadRequestDraft(key);
    if (draft) {
      applyRef.current(draft);
      setRestored(true);
    }
    setReady(true);
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    if (!isDirty) {
      clearRequestDraft(key);
      return;
    }
    try {
      localStorage.setItem(key, `{"savedAt":${Date.now()},"values":${serialized}}`);
    } catch {
      // Bộ nhớ đầy hoặc bị chặn: form vẫn dùng bình thường.
    }
  }, [ready, isDirty, key, serialized]);

  const dismiss = useCallback(() => setRestored(false), []);
  return { restored, dismiss };
}
