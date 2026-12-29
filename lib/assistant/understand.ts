/**
 * Hiểu nhanh câu hỏi ở phía máy chủ (không gọi AI, không đọc DB): viết tắt kiểu nhắn tin, kỳ thời gian
 * đang hỏi, câu nối tiếp. Dùng để lấy sẵn tài liệu + số liệu trước khi gọi AI, nhờ vậy trả lời trong 1 vòng.
 * CHỈ dùng ở máy chủ (có regex lookbehind, Safari iOS 15 không hiểu).
 * Đoán nhầm không làm sai câu trả lời: chỉ thừa/thiếu phần tra sẵn, AI vẫn tự tra được.
 */

/** Bỏ dấu, chữ thường, chỉ giữ chữ và số. */
export function normalizeText(text: string): string {
  return text
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Viết tắt hay gặp (đã bỏ dấu) → từ đầy đủ. Chỉ thêm từ gần như không có nghĩa khác. */
const ABBREVIATIONS: Record<string, string> = {
  k: "khong", ko: "khong", kh: "khong", kg: "khong", hok: "khong", hong: "khong", khum: "khong",
  dc: "duoc", dcj: "duoc gi", j: "gi", r: "roi", vs: "voi", lm: "lam", ntn: "nhu the nao", bn: "bao nhieu", bnh: "bao nhieu",
  mk: "mat khau", pass: "mat khau", tk: "tai khoan", tg: "thoi gian", dt: "dien thoai", sdt: "so dien thoai", tb: "thong bao",
  nv: "nhan vien", ql: "quan ly", qly: "quan ly", gd: "giam doc", kt: "ke toan", bv: "bao ve", cty: "cong ty", ct: "cong ty",
  np: "nghi phep", ot: "tang ca", cn: "chu nhat", ki: "ky", hum: "hom", bjo: "bay gio", ktra: "kiem tra",
};

/** normalizeText + mở rộng viết tắt: "duyệt xong r có hủy đc k" → "duyet xong roi co huy duoc khong". */
export function normalizeQuestion(text: string): string {
  return normalizeText(text).split(" ").map((word) => ABBREVIATIONS[word] ?? word).join(" ");
}

export type NamedPeriod = "hom_nay" | "hom_qua" | "ngay_mai" | "sap_toi" | "tuan_nay" | "tuan_truoc" | "tuan_sau" | "thang_nay" | "thang_truoc" | "thang_sau";

const PERIOD_PATTERNS: Array<[NamedPeriod, RegExp]> = [
  ["hom_nay", /\b(hom nay|bua nay|sang nay|chieu nay|bay gio)\b/],
  ["hom_qua", /\b(hom qua|chieu qua|sang qua)\b/],
  ["ngay_mai", /\b(ngay mai|sang mai|chieu mai)\b|^mai\b/],
  ["sap_toi", /\b((may|vai|nhung|cac) (hom|ngay|bua) (toi|nua|sau)|sap toi|sap nghi|7 ngay toi)\b/],
  ["tuan_nay", /\btuan nay\b/],
  ["tuan_truoc", /\btuan (truoc|roi|vua roi|vua qua|qua)\b/],
  ["tuan_sau", /\btuan (sau|toi)\b/],
  ["thang_nay", /\bthang nay\b/],
  ["thang_truoc", /\bthang (truoc|roi|vua roi|vua qua|qua)\b/],
  ["thang_sau", /\bthang (sau|toi)\b/],
];

/** Kỳ được nhắc trong câu hỏi: kỳ có tên (đổi ra ngày ở dateAnchors) hoặc khoảng ngày cụ thể (YYYY-MM-DD). */
export type AskedPeriod = NamedPeriod | { from: string; to: string };

/** Mỗi câu hỏi tra sẵn tối đa bấy nhiêu kỳ (vd. "tháng này so với tháng trước"). */
const MAX_PERIODS = 2;
/** Câu nối tiếp thường ngắn: "còn ai nữa", "cụ thể là ai". */
const FOLLOW_UP_MAX_WORDS = 8;

const pad = (value: number) => String(value).padStart(2, "0");

/** "24/12", "24/12/2026", "tháng 11", "tháng 11/2025" → khoảng ngày; không ghi năm thì lấy năm hiện tại. */
function explicitRanges(text: string, today: string): Array<{ from: string; to: string }> {
  const currentYear = Number(today.slice(0, 4));
  const ranges: Array<{ from: string; to: string }> = [];
  const lower = text.toLocaleLowerCase("vi").normalize("NFC");
  const withoutDates = lower.replace(/(?<![\d/])(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?(?![\d/])/g, (match, day, month, year) => {
    // "tháng 11/2025" không rơi vào đây vì năm có 4 chữ số; "1/2 ngày" là nửa ngày, không phải ngày 1/2.
    const date = new Date(Date.UTC(Number(year ?? currentYear), Number(month) - 1, Number(day)));
    const valid = date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day);
    if (!valid || new RegExp(`${match} (ngày|buổi)`).test(lower)) return match;
    const iso = date.toISOString().slice(0, 10);
    ranges.push({ from: iso, to: iso });
    return " ";
  });
  for (const match of Array.from(withoutDates.matchAll(/tháng (\d{1,2})(?!\d)(?:\s*(?:[/-]|năm)\s*(\d{4}))?/g))) {
    const month = Number(match[1]);
    const year = Number(match[2] ?? currentYear);
    if (month < 1 || month > 12) continue;
    ranges.push({ from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}` });
  }
  // "từ 5/12 đến 10/12" là một khoảng, không phải hai ngày rời.
  if (ranges.length === 2 && /(đến|tới)/.test(lower) && ranges[0].from <= ranges[1].to) return [{ from: ranges[0].from, to: ranges[1].to }];
  return ranges;
}

function periodsIn(text: string, today: string): AskedPeriod[] {
  const normalized = normalizeQuestion(text);
  return [...explicitRanges(text, today), ...PERIOD_PATTERNS.filter(([, pattern]) => pattern.test(normalized)).map(([period]) => period)];
}

export function isShortFollowUp(question: string): boolean {
  return normalizeText(question).split(" ").length <= FOLLOW_UP_MAX_WORDS;
}

/** Kỳ được hỏi; câu nối tiếp ngắn không nêu kỳ thì lấy kỳ của câu hỏi liền trước. */
export function detectPeriods(question: string, today: string, previousQuestion?: string): AskedPeriod[] {
  const found = periodsIn(question, today);
  if (found.length) return found.slice(0, MAX_PERIODS);
  return previousQuestion && isShortFollowUp(question) ? periodsIn(previousQuestion, today).slice(0, MAX_PERIODS) : [];
}

/** Có nhắc tới bản thân ("tôi", "mình", "em", "e", "t"). */
export function mentionsSelf(question: string): boolean {
  return /\b(toi|minh|em|e|t)\b/.test(normalizeText(question));
}

/** Hỏi ai duyệt / có cần duyệt / quản lý là ai: phải trả lời theo người duyệt THẬT của người hỏi, không dùng câu FAQ chung. */
export function asksAboutApprover(question: string): boolean {
  const text = normalizeQuestion(question);
  return /\b(duyet|ky)\b.*\b(ai|nguoi nao)\b|\b(ai|nguoi nao|gui cho)\b.*\b(duyet|ky)\b/.test(text) || /\b(quan ly|sep|truong nhom|leader)\b.*\bai\b/.test(text);
}

/** Hỏi về người khác hoặc cả nhóm/phòng/công ty ("hôm nay ai nghỉ", "phòng mình có ai đi muộn"). */
export function asksAboutOthers(question: string): boolean {
  return /\b(ai|nhung ai|nguoi nao|may nguoi|bao nhieu nguoi|moi nguoi|dong nghiep|cong ty|phong|team|nhom)\b/.test(normalizeQuestion(question));
}
