import { NextResponse, type NextRequest } from "next/server";
import { REQUEST_PATH_HEADER } from "@/lib/auth/next-path";

/** Server component không tự biết URL đang mở: ghi vào header cho requireAuth() dùng. */
export function middleware(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(
    REQUEST_PATH_HEADER,
    // Header chỉ nhận ký tự ASCII; pathname/search của NextURL đã được mã hoá sẵn.
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Bỏ qua API, tệp build và tệp tĩnh (đường dẫn có dấu chấm).
  matcher: ["/((?!api/|_next/|.*\\.).*)"],
};
