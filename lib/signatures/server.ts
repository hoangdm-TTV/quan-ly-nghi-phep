import type { PoolClient } from "pg";
import { query } from "@/lib/db/pool";

export type SignatureRequestType = "LEAVE" | "OUT_OFFICE";
export type SignerRole = "APPLICANT" | "LEAD" | "DIRECTOR" | "ADMIN";

export interface RequestSignature {
  signer_role: SignerRole;
  signer_id: string;
  signer_name: string;
  /** Ảnh chữ ký; null với người duyệt (chỉ phê duyệt, không ký). */
  signature_data: string | null;
  signed_at: Date;
}

const PNG_DATA_URL_PREFIX = "data:image/png;base64,";
const MAX_SIGNATURE_LENGTH = 400_000;
const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** Chỉ chấp nhận ảnh PNG dạng data URL do ô ký sinh ra; trả null nếu không hợp lệ. */
export function parseSignatureDataUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (
    !trimmed.startsWith(PNG_DATA_URL_PREFIX) ||
    trimmed.length > MAX_SIGNATURE_LENGTH
  ) {
    return null;
  }
  const base64 = trimmed.slice(PNG_DATA_URL_PREFIX.length);
  if (base64.length < 100 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  const header = Buffer.from(base64.slice(0, 16), "base64");
  if (!header.subarray(0, 8).equals(PNG_MAGIC)) return null;
  return trimmed;
}

export async function getUserSignature(userId: string): Promise<string | null> {
  const result = await query<{ signature_data: string | null }>(
    "SELECT signature_data FROM users WHERE id = $1 LIMIT 1",
    [userId],
  );
  return result.rows[0]?.signature_data || null;
}

export async function saveUserSignature(
  userId: string,
  signature: string,
): Promise<void> {
  await query(
    `UPDATE users
        SET signature_data = $1, signature_updated_at = NOW(), updated_at = NOW()
      WHERE id = $2`,
    [signature, userId],
  );
}

/**
 * Chữ ký dùng cho lần ký này: chữ ký vừa vẽ (đồng thời lưu làm chữ ký mẫu)
 * hoặc chữ ký mẫu đã lưu nếu người dùng không vẽ lại.
 */
export async function resolveSignerSignature(
  userId: string,
  submitted: FormDataEntryValue | null,
): Promise<{ signature?: string; error?: string }> {
  try {
    if (typeof submitted === "string" && submitted.trim()) {
      const signature = parseSignatureDataUrl(submitted);
      if (!signature) {
        return { error: "Chữ ký không hợp lệ. Vui lòng ký lại." };
      }
      await saveUserSignature(userId, signature);
      return { signature };
    }
    const saved = await getUserSignature(userId);
    if (!saved) {
      return { error: "Bạn chưa ký. Vui lòng ký vào ô chữ ký trước khi gửi." };
    }
    return { signature: saved };
  } catch (error) {
    console.error("[Resolve Signature Error]", error);
    return { error: "Không thể đọc chữ ký lúc này. Vui lòng thử lại sau." };
  }
}

/**
 * Ghi vào đơn trong transaction của thao tác gửi/duyệt: chữ ký của người làm
 * đơn, hoặc dấu xác nhận đã duyệt (signature = null) của người duyệt.
 */
export async function recordRequestSignature(
  client: PoolClient,
  input: {
    requestType: SignatureRequestType;
    requestId: string;
    signerRole: SignerRole;
    signerId: string;
    signerName: string;
    signature: string | null;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO request_signatures
       (request_type, request_id, signer_role, signer_id, signer_name, signature_data)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (request_type, request_id, signer_role)
     DO UPDATE SET signer_id = EXCLUDED.signer_id,
                   signer_name = EXCLUDED.signer_name,
                   signature_data = EXCLUDED.signature_data,
                   signed_at = NOW()`,
    [
      input.requestType,
      input.requestId,
      input.signerRole,
      input.signerId,
      input.signerName,
      // Người duyệt không ký: ghi chuỗi rỗng thay vì NULL để chạy được cả khi
      // cột signature_data trong cơ sở dữ liệu còn ràng buộc NOT NULL.
      input.signature ?? "",
    ],
  );
}

/** Chủ đơn sửa đơn đang chờ duyệt: ký lại theo nội dung mới bằng chữ ký mẫu hiện tại. */
export async function refreshApplicantSignature(
  client: PoolClient,
  requestType: SignatureRequestType,
  requestId: string,
  userId: string,
): Promise<void> {
  await client.query(
    `UPDATE request_signatures rs
        SET signature_data = u.signature_data, signed_at = NOW()
       FROM users u
      WHERE u.id = $3
        AND u.signature_data IS NOT NULL
        AND rs.request_type = $1
        AND rs.request_id = $2
        AND rs.signer_role = 'APPLICANT'`,
    [requestType, requestId, userId],
  );
}

export type SignatureSnapshot = {
  signer_role: SignerRole;
  signer_id: string;
  signer_name: string;
  signature_data: string | null;
  signed_at: string;
};

/**
 * Khi đơn đã duyệt được gửi duyệt lại: chụp lại toàn bộ chữ ký hiện có (để
 * khôi phục nếu bản cập nhật không được duyệt) rồi gỡ dấu duyệt của người duyệt.
 */
export async function takeRequestSignaturesForRevision(
  client: PoolClient,
  requestType: SignatureRequestType,
  requestId: string,
): Promise<SignatureSnapshot[]> {
  const result = await client.query<SignatureSnapshot>(
    `SELECT signer_role, signer_id, signer_name, signature_data,
            to_char(signed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS signed_at
       FROM request_signatures
      WHERE request_type = $1 AND request_id = $2`,
    [requestType, requestId],
  );
  await client.query(
    `DELETE FROM request_signatures
      WHERE request_type = $1 AND request_id = $2 AND signer_role <> 'APPLICANT'`,
    [requestType, requestId],
  );
  return result.rows;
}

/** Khôi phục đúng bộ chữ ký đã chụp, thay cho mọi chữ ký hiện có của đơn. */
export async function restoreRequestSignatures(
  client: PoolClient,
  requestType: SignatureRequestType,
  requestId: string,
  signatures: SignatureSnapshot[],
): Promise<void> {
  await client.query(
    `DELETE FROM request_signatures WHERE request_type = $1 AND request_id = $2`,
    [requestType, requestId],
  );
  if (!signatures.length) return;
  // Chèn cả bộ chữ ký bằng 1 câu INSERT (thay vì 1 câu mỗi chữ ký).
  await client.query(
    `INSERT INTO request_signatures
       (request_type, request_id, signer_role, signer_id, signer_name, signature_data, signed_at)
     SELECT $1, $2, s.signer_role, s.signer_id, s.signer_name, s.signature_data, s.signed_at
       FROM unnest($3::varchar[], $4::uuid[], $5::varchar[], $6::text[], $7::timestamptz[])
         AS s(signer_role, signer_id, signer_name, signature_data, signed_at)`,
    [
      requestType,
      requestId,
      signatures.map((item) => item.signer_role),
      signatures.map((item) => item.signer_id),
      signatures.map((item) => item.signer_name),
      signatures.map((item) => item.signature_data ?? ""),
      signatures.map((item) => item.signed_at),
    ],
  );
}

export async function hasApplicantSignature(
  client: PoolClient,
  requestType: SignatureRequestType,
  requestId: string,
): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM request_signatures
      WHERE request_type = $1 AND request_id = $2 AND signer_role = 'APPLICANT'
      LIMIT 1`,
    [requestType, requestId],
  );
  return Boolean(result.rowCount);
}

export async function getRequestSignatures(
  requestType: SignatureRequestType,
  requestId: string,
): Promise<Partial<Record<SignerRole, RequestSignature>>> {
  const result = await query<RequestSignature>(
    `SELECT signer_role, signer_id, signer_name, signature_data, signed_at
       FROM request_signatures
      WHERE request_type = $1 AND request_id = $2`,
    [requestType, requestId],
  );
  const bySlot: Partial<Record<SignerRole, RequestSignature>> = {};
  for (const row of result.rows) {
    // Người duyệt không ký nên không có ảnh. Ảnh chữ ký đã được kiểm tra khi
    // ghi; kiểm tra lại trước khi đưa vào thẻ <img>.
    if (!row.signature_data) {
      bySlot[row.signer_role] = { ...row, signature_data: null };
    } else if (parseSignatureDataUrl(row.signature_data)) {
      bySlot[row.signer_role] = row;
    }
  }
  return bySlot;
}
