"use client";

import { useEffect } from "react";
import { sectionOfPath, type ActivitySection } from "@/lib/activity/sections";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";

type SentToday = { day: string; sections: ActivitySection[] };

function readSent(key: string, day: string): SentToday {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as SentToday | null;
    if (saved?.day === day && Array.isArray(saved.sections)) return saved;
  } catch {
    // Trình duyệt chặn localStorage hoặc dữ liệu hỏng: coi như chưa gửi, máy chủ tự bỏ trùng.
  }
  return { day, sections: [] };
}

async function ping(userId: string, section: ActivitySection) {
  const key = `activity:${userId}`;
  const day = getVietnamDateOnly();
  if (readSent(key, day).sections.includes(section)) return;
  try {
    const response = await fetch("/api/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section }),
      keepalive: true,
    });
    if (!response.ok) return;
    // Đọc lại: mục khác có thể vừa được ghi trong lúc chờ.
    const sent = readSent(key, day);
    localStorage.setItem(key, JSON.stringify({ day, sections: [...sent.sections, section] }));
  } catch {
    // Mất mạng hoặc không lưu được: lần mở trang sau gửi lại.
  }
}

/** Báo mục đang mở, mỗi mục nhiều nhất một lần mỗi ngày trên mỗi máy. */
export function useActivityPing(userId: string, pathname: string) {
  const section = sectionOfPath(pathname);
  useEffect(() => {
    if (!section) return;
    // App cài trên điện thoại thường được mở lại từ nền, không tải lại trang.
    const send = () => {
      if (document.visibilityState === "visible") void ping(userId, section);
    };
    send();
    document.addEventListener("visibilitychange", send);
    return () => document.removeEventListener("visibilitychange", send);
  }, [userId, section]);
}
