"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { betterFix, isPrecise, type Fix } from "@/lib/hourly-checks/place";

export type Facing = "environment" | "user";

function explain(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "Bạn chưa cho phép dùng máy ảnh. Hãy mở cài đặt trình duyệt, cho phép Máy ảnh rồi thử lại.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Không tìm thấy máy ảnh trên thiết bị này.";
  if (name === "NotReadableError") return "Máy ảnh đang được ứng dụng khác dùng. Hãy đóng ứng dụng đó rồi thử lại.";
  return "Không mở được máy ảnh. Hãy mở trang này bằng Safari hoặc Chrome, không mở trong Zalo hay Facebook.";
}

/** Máy ảnh chưa đưa hình ra thì trình duyệt phát tạm khung đen 2×2; phải có hình thật mới cho chụp. */
const MIN_FRAME_SIDE = 100;
export const hasPicture = (video: HTMLVideoElement) => Math.min(video.videoWidth, video.videoHeight) >= MIN_FRAME_SIDE;

/** Mở máy ảnh trong lúc component còn hiện, tự tắt khi rời đi. */
export function useCamera(facing: Facing) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let closed = false;
    const element = videoRef.current;
    const checkPicture = () => {
      if (!closed && element) setReady(hasPicture(element));
    };
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    setReady(false);
    setError(null);
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } },
        });
        if (closed) return stop();
        if (!element) return;
        element.srcObject = stream;
        // Đổi từ khung tạm sang hình thật thì kích thước đổi theo.
        element.addEventListener("resize", checkPicture);
        await element.play();
        checkPicture();
      } catch (cause) {
        stop();
        if (!closed) setError(explain(cause));
      }
    })();
    return () => {
      closed = true;
      element?.removeEventListener("resize", checkPicture);
      stop();
    };
  }, [facing]);

  return { videoRef, ready, error };
}

export type PlaceState =
  /** `accuracy`: sai số tốt nhất tới lúc này, chưa đo được lần nào thì null. */
  | { status: "searching"; accuracy: number | null }
  | { status: "found"; fix: Fix }
  | { status: "failed"; message: string };

/** Từ lần đo đầu tiên, chờ thêm chừng này để GPS bắt chính xác; hết giờ thì dùng lần đo tốt nhất đang có. */
const SETTLE_MS = 15_000;

/** Theo dõi vị trí, chờ tới khi đủ chính xác rồi giữ lần đo tốt nhất. */
export function usePlace() {
  const [place, setPlace] = useState<PlaceState>({ status: "searching", accuracy: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!navigator.geolocation) {
      setPlace({ status: "failed", message: "Thiết bị này không có định vị." });
      return;
    }
    setPlace({ status: "searching", accuracy: null });
    let best: Fix | null = null;
    let settled = false;
    let timer: number | undefined;
    const show = () => {
      if (!best) return;
      setPlace(settled || isPrecise(best.accuracy) ? { status: "found", fix: best } : { status: "searching", accuracy: best.accuracy });
    };
    const settle = () => {
      settled = true;
      show();
    };
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        best = betterFix(best, { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, at: Date.now() });
        timer ??= window.setTimeout(settle, SETTLE_MS);
        show();
      },
      (error) => {
        // Đã có vị trí mà lần đo sau lỗi (vào trong nhà) thì vẫn dùng vị trí cũ.
        if (best) return;
        setPlace({
          status: "failed",
          message:
            error.code === error.PERMISSION_DENIED
              ? "Bạn chưa cho phép lấy vị trí. Hãy bật Vị trí cho trang này rồi thử lại."
              : "Chưa lấy được vị trí. Hãy bật định vị và đứng chỗ thoáng.",
        });
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
    return () => {
      navigator.geolocation.clearWatch(watch);
      window.clearTimeout(timer);
    };
  }, [attempt]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { place, retry };
}

/** Mạng chậm thì thôi chờ tên đường, chụp với tọa độ. */
const ADDRESS_TIMEOUT_MS = 6_000;

/** Tên đường, phường, tỉnh của vị trí. `loading` chỉ đúng ở lần tra đầu; đang tra lại thì vẫn dùng tên cũ. */
export function useAddress(fix: Fix | null) {
  const [result, setResult] = useState<{ address: string | null } | null>(null);
  // Nhích vài mét thì không tra lại.
  const query = fix && `lat=${fix.latitude.toFixed(4)}&lon=${fix.longitude.toFixed(4)}`;
  useEffect(() => {
    if (!query) return;
    let closed = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), ADDRESS_TIMEOUT_MS);
    fetch(`/api/hourly-checks/address?${query}`, { cache: "no-store", signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .catch(() => null)
      .then((body: { address: string | null } | null) => {
        window.clearTimeout(timer);
        if (!closed) setResult({ address: body?.address ?? null });
      });
    return () => {
      closed = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  return { address: (query && result?.address) || null, loading: Boolean(query) && !result };
}
