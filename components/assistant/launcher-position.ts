/** Chỗ đặt nút trợ lý: bám cạnh trái/phải, `up` = 0 (thấp nhất) … 1 (cao nhất) nên đổi cỡ hay xoay màn hình vẫn đúng chỗ. */
export interface LauncherPosition {
  side: "left" | "right";
  up: number;
}

export const DEFAULT_POSITION: LauncherPosition = { side: "right", up: 0 };

const STORAGE_KEY = "assistant-launcher";

export const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/** Dữ liệu lưu hỏng hoặc thiếu thì về chỗ mặc định. */
export function parsePosition(raw: string | null): LauncherPosition {
  try {
    const value = JSON.parse(raw ?? "null") as Partial<LauncherPosition> | null;
    if ((value?.side === "left" || value?.side === "right") && Number.isFinite(value.up)) {
      return { side: value.side, up: clamp(value.up as number, 0, 1) };
    }
  } catch {
    // Dùng mặc định bên dưới.
  }
  return DEFAULT_POSITION;
}

/** Nơi nút dừng sau khi thả: cạnh gần hơn, độ cao giữ nguyên trong khoảng cho phép. */
export function snapPosition(
  dropped: { centerX: number; top: number },
  area: { left: number; right: number; highestTop: number; lowestTop: number },
): LauncherPosition {
  const range = area.lowestTop - area.highestTop;
  return {
    side: dropped.centerX < (area.left + area.right) / 2 ? "left" : "right",
    up: range > 0 ? clamp((area.lowestTop - dropped.top) / range, 0, 1) : 0,
  };
}

// Trình duyệt chặn lưu trữ (chế độ riêng tư): vẫn kéo được, chỉ không nhớ chỗ.
export function loadPosition(): LauncherPosition {
  try {
    return parsePosition(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_POSITION;
  }
}

export function savePosition(position: LauncherPosition) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Bỏ qua.
  }
}
