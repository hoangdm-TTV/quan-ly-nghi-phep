/** Phản hồi của các route trả tệp riêng tư (giấy tờ, ảnh). */

export function fileNotFound() {
  return new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store" },
  });
}

export function fileUnauthorized() {
  return new Response("Unauthorized", {
    status: 401,
    headers: { "Cache-Control": "no-store" },
  });
}

/** Tải tệp về máy; tên tệp do người dùng đặt nên phải lọc trước khi đưa vào header. */
export function attachmentResponse(data: Buffer, mimeType: string, fileName: string) {
  const safeName = fileName.replace(/[\r\n"\\]/g, "_").slice(0, 180);
  const asciiName = safeName.replace(/[^\x20-\x7E]/g, "_");
  const encodedName = encodeURIComponent(safeName).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return new Response(new Uint8Array(data), {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(data.byteLength),
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
