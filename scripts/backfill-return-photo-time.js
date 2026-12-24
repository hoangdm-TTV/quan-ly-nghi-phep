/**
 * Script chạy MỘT LẦN (sau migration 018): đọc giờ Timemark IN TRÊN ẢNH cho các đơn
 * ra ngoài đã tải ảnh nhưng ảnh mất EXIF (return_photo_taken_at IS NULL), bằng Gemini.
 * Đọc được → lưu return_photo_taken_at + return_photo_time_source = 'WATERMARK';
 * giờ về/tăng ca tự tính lại theo giờ này (RETURN_AT_SQL) nếu hợp lệ.
 *
 * Cách chạy:
 *   node scripts/backfill-return-photo-time.js --dry-run   (chỉ in kết quả, không ghi)
 *   node scripts/backfill-return-photo-time.js
 *
 * Prompt và cách kiểm tra kết quả giống lib/out-office/watermark-time.ts + parseWatermarkAnswer.
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

function loadEnv() {
  for (const name of [".env.local", ".env"]) {
    const file = path.resolve(process.cwd(), name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
      if (match && process.env[match[1]] === undefined) {
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
      }
    }
  }
}

const PROMPT = `Ảnh này chụp bằng app Timemark, có in ngày giờ lên ảnh (giờ lớn dạng HH:MM, thường cạnh chữ "Điểm danh", và dòng ngày như "Thứ Ba, 22 Tháng 12,2026").
Chỉ đọc chữ ngày giờ IN TRÊN ẢNH, không đoán, không dùng nội dung khác.
Trả về JSON: {"date":"YYYY-MM-DD","time":"HH:MM"}. Không thấy rõ ngày hoặc giờ thì để null.`;

const MODELS = [process.env.AI_MODEL?.trim() || "gemini-3.1-flash-lite", "gemini-flash-lite-latest"];

function parseAnswer(answer, reference) {
  try {
    const { date, time } = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
    const d = typeof date === "string" && date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const t = typeof time === "string" && time.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!d || !t || Number(t[1]) > 23 || Number(t[2]) > 59) return null;
    const result = new Date(`${d[1]}-${d[2]}-${d[3]}T${t[1].padStart(2, "0")}:${t[2]}:00+07:00`);
    if (Number.isNaN(result.getTime())) return null;
    if (Math.abs(result - reference) > 2 * 24 * 3600 * 1000) return null;
    return result;
  } catch {
    return null;
  }
}

async function readWatermark(bytes, mimeType, reference) {
  for (const model of [...new Set(MODELS)]) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "x-goog-api-key": process.env.AI_API_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: bytes.toString("base64") } }, { text: PROMPT }] }],
            generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: 200 },
          }),
          signal: AbortSignal.timeout(20_000),
        },
      );
      if (!response.ok) {
        console.warn(`  ${model}: HTTP ${response.status}`);
        continue;
      }
      const payload = await response.json();
      const text = (payload.candidates?.[0]?.content?.parts || []).map((part) => part.text || "").join("").trim();
      if (!text) continue;
      return { answer: text.replace(/\s+/g, " "), takenAt: parseAnswer(text, reference) };
    } catch (error) {
      console.warn(`  ${model}: ${error.name || error}`);
    }
  }
  return { answer: null, takenAt: null };
}

async function main() {
  loadEnv();
  const dryRun = process.argv.includes("--dry-run");
  if (!process.env.AI_API_KEY) throw new Error("Thiếu AI_API_KEY trong .env");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const { rows } = await pool.query(
      `SELECT id, return_photo_type, return_photo_data, actual_return_at
         FROM out_office_requests
        WHERE return_method = 'PHOTO'
          AND return_photo_data IS NOT NULL
          AND return_photo_taken_at IS NULL
        ORDER BY actual_return_at`,
    );
    console.log(`${rows.length} đơn có ảnh chưa có giờ chụp${dryRun ? " (dry-run)" : ""}.`);
    let updated = 0;
    for (const row of rows) {
      const { answer, takenAt } = await readWatermark(row.return_photo_data, row.return_photo_type, row.actual_return_at);
      console.log(
        `- ${row.id.slice(0, 8)} tải lúc ${row.actual_return_at.toISOString()} → ${answer ?? "lỗi gọi AI"} → ${
          takenAt ? takenAt.toISOString() : "bỏ qua"
        }`,
      );
      if (!takenAt || dryRun) continue;
      const result = await pool.query(
        `UPDATE out_office_requests
            SET return_photo_taken_at = $2, return_photo_time_source = 'WATERMARK'
          WHERE id = $1 AND return_photo_taken_at IS NULL`,
        [row.id, takenAt],
      );
      updated += result.rowCount;
    }
    console.log(dryRun ? "Dry-run xong, không ghi gì." : `Đã cập nhật ${updated} đơn.`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
