import { createHash } from "crypto";

/**
 * DB chỉ lưu sha256 của token phiên (cookie giữ token gốc): lộ bản sao DB/backup
 * cũng không dùng được để đăng nhập thay người khác.
 */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Các giá trị `sessions.id` ứng với một token: hash (session tạo từ nay) và
 * token gốc (session tạo trước khi chuyển sang lưu hash — tự hết hạn sau 7 ngày,
 * khi đó có thể bỏ phần tử thứ hai).
 */
export function sessionIdCandidates(token: string): string[] {
  return [hashSessionToken(token), token];
}
