import "server-only";

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const TIMEOUT_MS = 30_000;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const DEFAULT_NAME = "Google Sheet";

/** Lỗi lấy file, nội dung hiện thẳng cho người dùng. `retryable`: lỗi tạm thời, nên thử lại. */
export class GoogleSheetError extends Error {
  constructor(message: string, readonly retryable = false) {
    super(message);
  }
}

/** Lấy id file từ link Google Sheet (hoặc chính id). */
export function parseSheetFileId(value: string): string | null {
  const text = value.trim();
  const id = /\/d\/([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? text;
  return /^[A-Za-z0-9_-]{20,100}$/.test(id) ? id : null;
}

function fileNameOf(response: Response): string {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(response.headers.get("content-disposition") ?? "")?.[1];
  try {
    return encoded ? decodeURIComponent(encoded) : DEFAULT_NAME;
  } catch {
    return DEFAULT_NAME;
  }
}

/**
 * Tải cả file dạng .xlsx qua link chia sẻ, không đăng nhập: chỉ được khi file đang mở cho
 * "Bất kỳ ai có đường liên kết". Dùng được cho cả Google Sheet lẫn file Excel để trên Drive.
 */
export async function downloadSheetWorkbook(fileId: string): Promise<{ name: string; bytes: Buffer }> {
  let response: Response;
  try {
    response = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(fileId)}/export?format=xlsx`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GoogleSheetError("Không kết nối được tới Google.", true);
  }
  if (response.status === 429 || response.status >= 500) {
    throw new GoogleSheetError(`Google đang bận (mã ${response.status}).`, true);
  }
  if (response.status === 404) {
    throw new GoogleSheetError("Không tìm thấy file trên Google. Kiểm tra lại link.");
  }
  // File không mở cho người có link: Google trả 401/403 hoặc chuyển sang trang đăng nhập (HTML, mã 200).
  if (!response.ok || !response.headers.get("content-type")?.startsWith(XLSX_TYPE)) {
    throw new GoogleSheetError(
      "Google không cho đọc file qua link. File cần mở cho người có link xem và tải xuống.",
    );
  }
  if (Number(response.headers.get("content-length")) > MAX_FILE_BYTES) {
    throw new GoogleSheetError("File trên Google quá lớn (tối đa 15MB).");
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(await response.arrayBuffer());
  } catch {
    throw new GoogleSheetError("Mất kết nối khi đang tải file từ Google.", true);
  }
  if (bytes.length > MAX_FILE_BYTES) throw new GoogleSheetError("File trên Google quá lớn (tối đa 15MB).");
  return { name: fileNameOf(response), bytes };
}
