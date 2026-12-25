import "server-only";
import { NextResponse } from "next/server";
import { getAllowedOriginHosts } from "./allowed-origins.mjs";

/**
 * Chống CSRF cho API route thay đổi dữ liệu (POST/PUT/PATCH/DELETE).
 * - Trình duyệt mới gửi `Sec-Fetch-Site`: chỉ nhận "same-origin" (hoặc "none" =
 *   người dùng tự gõ/mở). "same-site" (subdomain khác) và "cross-site" bị chặn.
 * - Trình duyệt cũ (iOS 15): so host của `Origin` với Host/X-Forwarded-Host. Khi proxy
 *   báo app đang chạy HTTPS (X-Forwarded-Proto) thì không nhận Origin http:// — trang
 *   http cùng tên miền có thể bị chèn nội dung trên đường truyền.
 * - Không có cả hai header (curl, script phía server): cho qua — đây không
 *   phải tình huống CSRF vì kẻ tấn công không có cookie của nạn nhân.
 */
export function isSameOriginRequest(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin" || fetchSite === "none";

  const origin = request.headers.get("origin");
  if (!origin) return true;
  let originHost: string;
  let originProtocol: string;
  try {
    const url = new URL(origin);
    originHost = url.host.toLowerCase();
    originProtocol = url.protocol;
  } catch {
    return false;
  }
  // Chỉ chặn chiều này: proxy không gửi X-Forwarded-Proto thì Next tự điền "http",
  // nên Origin https:// với proto "http" vẫn là bình thường.
  const servedOverHttps = (request.headers.get("x-forwarded-proto") ?? "")
    .split(",")
    .some((value) => value.trim().toLowerCase() === "https");
  if (servedOverHttps && originProtocol !== "https:") return false;
  const hosts = [
    request.headers.get("x-forwarded-host"),
    request.headers.get("host"),
  ]
    .flatMap((value) => (value ? value.split(",") : []))
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return (
    hosts.includes(originHost) ||
    getAllowedOriginHosts().includes(originHost)
  );
}

export class RequestBodyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Đọc body JSON có giới hạn kích thước (giới hạn `bodySizeLimit` của Next chỉ
 * áp dụng cho Server Actions, không cho route handler). Đọc theo luồng và dừng
 * ngay khi vượt `maxBytes`, nên không nạp cả body lớn vào RAM.
 * Trả `null` nếu body rỗng hoặc không phải JSON hợp lệ.
 */
export async function readJsonBody(
  request: Request,
  maxBytes: number,
): Promise<unknown> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new RequestBodyError("Dữ liệu gửi lên quá lớn.", 413);
  }
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new RequestBodyError("Dữ liệu gửi lên quá lớn.", 413);
    }
    chunks.push(value);
  }
  if (!total) return null;
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

/**
 * Kiểm tra chung cho API route thay đổi dữ liệu: cùng nguồn + đọc body JSON
 * có giới hạn. Trả `{ response }` nếu phải dừng (403/413), ngược lại `{ body }`.
 */
export async function guardMutationRequest(
  request: Request,
  options: { maxBytes?: number; readBody?: boolean } = {},
): Promise<{ response: NextResponse } | { body: unknown }> {
  if (!isSameOriginRequest(request)) {
    return {
      response: NextResponse.json(
        { error: "Yêu cầu không hợp lệ." },
        { status: 403 },
      ),
    };
  }
  if (options.readBody === false) return { body: null };
  try {
    return { body: await readJsonBody(request, options.maxBytes ?? 64 * 1024) };
  } catch (error) {
    if (error instanceof RequestBodyError) {
      return {
        response: NextResponse.json(
          { error: error.message },
          { status: error.status },
        ),
      };
    }
    throw error;
  }
}
