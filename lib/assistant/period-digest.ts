import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { hasWiderScope, type DataSource, type Row } from "@/lib/assistant/catalog";
import { dateAnchors } from "@/lib/assistant/system-prompt";
import type { ToolCallLog } from "@/lib/assistant/tools";
import { normalizeText, type AskedPeriod, type NamedPeriod } from "@/lib/assistant/understand";
import type { SafeUser } from "@/lib/types/user";

/**
 * Số liệu tra sẵn cho kỳ được nhắc trong câu hỏi ("hôm nay ai nghỉ", "tháng trước ai tăng ca nhiều nhất"):
 * máy chủ đếm/cộng/xếp hạng rồi đưa vào lời dặn → AI trả lời trong 1 vòng, không phải gọi công cụ.
 * Dùng lại đúng các nguồn tra cứu nên cùng phạm vi quyền, cùng cách tính. Nguồn bị Admin tắt thì bỏ qua.
 */

const PERIOD_LABELS: Record<NamedPeriod, string> = {
  hom_nay: "Hôm nay", hom_qua: "Hôm qua", ngay_mai: "Ngày mai", sap_toi: "7 ngày tới (từ hôm nay)",
  tuan_nay: "Tuần này", tuan_truoc: "Tuần trước", tuan_sau: "Tuần sau",
  thang_nay: "Tháng này", thang_truoc: "Tháng trước", thang_sau: "Tháng sau",
};

/** Ít dòng thì kèm đủ danh sách; nhiều hơn chỉ kèm số tổng + xếp hạng. */
const MAX_LISTED_ROWS = 30;
const TOP_SIZE = 5;
/** Đồng hạng với người cuối bảng xếp hạng thì kể thêm tới bấy nhiêu. */
const MAX_TOP_WITH_TIES = 12;

const dmy = (iso: string) => iso.split("-").reverse().join("/");
const round1 = (value: number) => Math.round(value * 10) / 10;
const people = (rows: Row[]) => new Set(rows.map((row) => row.nhan_vien)).size;

/** 625 → "10 giờ 25 phút": đổi sẵn để AI chép đúng, không tự tính. */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return [hours ? `${hours} giờ` : "", rest || !hours ? `${rest} phút` : ""].filter(Boolean).join(" ");
}

type Measure = { of: (row: Row) => number; format: (total: number) => string };
const TIMES: Measure = { of: () => 1, format: (total) => `${total} lượt` };
const LEAVE_DAYS: Measure = { of: (row) => Number(row.so_ngay || 0), format: (total) => `${String(round1(total)).replace(".", ",")} ngày` };
const OVERTIME: Measure = { of: (row) => Number(row.phut_tang_ca || 0), format: formatMinutes };

/** "hạng 1: A 5 ngày; hạng 2: B 3 ngày" — xếp giảm dần, giữ người đồng hạng, nói rõ nếu còn người cùng mức chưa kể. */
export function ranking(rows: Row[], field: "nhan_vien" | "phong_ban", measure: Measure): string {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = String(row[field] ?? "Chưa phân bổ");
    totals.set(key, (totals.get(key) ?? 0) + measure.of(row));
  }
  const sorted = Array.from(totals.entries()).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi"));
  if (!sorted.length) return "";
  const lastValue = sorted[Math.min(TOP_SIZE, sorted.length) - 1][1];
  const tied = sorted.filter(([, value]) => value >= lastValue);
  const shown = tied.slice(0, MAX_TOP_WITH_TIES);
  // Đồng hạng thì cùng số thứ hạng.
  const text = shown.map(([name, value]) => `hạng ${sorted.findIndex(([, other]) => other === value) + 1}: ${name} ${measure.format(value)}`).join("; ");
  return tied.length > shown.length ? `${text}; và ${tied.length - shown.length} mục khác cùng mức ${measure.format(lastValue)}` : text;
}

function rankLines(rows: Row[], measure: Measure, wide: boolean): string[] {
  if (!wide || !rows.length) return [];
  const partial = people(rows) > TOP_SIZE ? " (chỉ những người đứng đầu, không phải tất cả)" : "";
  const lines = [`  Xếp theo người${partial}: ${ranking(rows, "nhan_vien", measure)}`];
  if (new Set(rows.map((row) => row.phong_ban)).size > 1) lines.push(`  Xếp theo phòng: ${ranking(rows, "phong_ban", measure)}`);
  return lines;
}

function listLines(rows: Row[], format: (row: Row) => Array<Row[string] | undefined>): string[] {
  if (!rows.length) return [];
  if (rows.length > MAX_LISTED_ROWS) return [`  (${rows.length} dòng, không kèm danh sách; cần từng đơn thì tra)`];
  return rows.map((row) => `  - ${format(row).filter((cell) => cell !== null && cell !== undefined && cell !== "").join(" · ")}`);
}

export function describeLeaves(rows: Row[], wide: boolean): string[] {
  const days = round1(rows.reduce((total, row) => total + Number(row.so_ngay || 0), 0));
  const crossing = rows.filter((row) => row.vuot_ky).length;
  const waiting = rows.filter((row) => String(row.trang_thai).startsWith("Chờ") && row.trang_thai !== "Chờ nộp giấy đã ký").length;
  return [
    rows.length
      ? `- Nghỉ phép: ${rows.length} đơn, ${people(rows)} người, tổng ${days} ngày${waiting ? `, trong đó ${waiting} đơn còn chờ duyệt` : ""}${crossing ? ` (${crossing} đơn kéo dài ra ngoài kỳ, số ngày tính cả đơn)` : ""}.`
      : "- Nghỉ phép: không có đơn nào.",
    ...rankLines(rows, LEAVE_DAYS, wide),
    ...listLines(rows, (row) => [
      wide ? `${row.nhan_vien} (${row.phong_ban})` : null,
      row.tu_ngay === row.den_ngay
        ? `${row.tu_ngay}${row.buoi_bat_dau === row.buoi_ket_thuc ? ` buổi ${row.buoi_bat_dau}` : ""}`
        : `${row.buoi_bat_dau} ${row.tu_ngay} → ${row.buoi_ket_thuc} ${row.den_ngay}`,
      `${row.so_ngay} ngày`, row.trang_thai, row.nguoi_duyet && `xử lý: ${row.nguoi_duyet}`,
    ]),
  ];
}

export function describeOutOffice(rows: Row[], wide: boolean): string[] {
  const out: string[] = [];
  for (const kind of ["Đi muộn", "Về sớm", "Ra ngoài"]) {
    const items = rows.filter((row) => row.loai === kind);
    out.push(items.length ? `- ${kind}: ${items.length} lượt, ${people(items)} người.` : `- ${kind}: không có.`);
    out.push(...rankLines(items, TIMES, wide));
  }
  const overtime = rows.filter((row) => Number(row.phut_tang_ca) > 0);
  const minutes = overtime.reduce((total, row) => total + Number(row.phut_tang_ca), 0);
  out.push(overtime.length ? `- Tăng ca: tổng ${formatMinutes(minutes)}, ${overtime.length} đơn, ${people(overtime)} người.` : "- Tăng ca: không có.");
  out.push(...rankLines(overtime, OVERTIME, wide));
  const late = rows.filter((row) => row.ve_muon === true);
  out.push(late.length ? `- Về muộn: ${late.length} lượt, ${people(late)} người.` : "- Về muộn: không có.");
  out.push(...rankLines(late, TIMES, wide));
  if (rows.length) out.push("- Từng đơn ra ngoài/đi muộn/về sớm:");
  out.push(...listLines(rows, (row) => [
    wide ? `${row.nhan_vien} (${row.phong_ban})` : null, row.ngay, row.loai, row.muc_dich, row.gio_dang_ky,
    row.gio_ra_thuc_te && `ra ${row.gio_ra_thuc_te}`, row.gio_ve_thuc_te && `về ${row.gio_ve_thuc_te}`,
    row.trang_thai, row.ly_do && `lý do: ${row.ly_do}`,
  ]));
  return out;
}

/** Người được nêu tên trong câu hỏi: đủ họ tên, hoặc hai chữ cuối ("viết long"). Chỉ một chữ thì dễ trùng → để AI tra. */
export function namedPeople(question: string, rows: Row[]): string[] {
  const text = ` ${normalizeText(question)} `;
  const names = Array.from(new Set(rows.map((row) => String(row.nhan_vien))));
  const mentioned = (name: string) => {
    const words = normalizeText(name).split(" ");
    return words.length >= 2 && text.includes(` ${words.slice(-2).join(" ")} `);
  };
  const exact = names.filter((name) => text.includes(` ${normalizeText(name)} `));
  return (exact.length ? exact : names.filter(mentioned)).slice(0, 3);
}

export type PeriodDigest = { text: string; calls: ToolCallLog[] };

export async function buildPeriodDigest(user: SafeUser, sources: DataSource[], periods: AskedPeriod[], self: boolean, question = ""): Promise<PeriodDigest | null> {
  if (!periods.length) return null;
  const wide = hasWiderScope(user);
  const anchors = dateAnchors();
  const calls: ToolCallLog[] = [];

  /** null = nguồn bị tắt, lỗi hoặc bị cắt dòng → không đưa số liệu (AI tự tra). */
  const rowsOf = async (key: string, period: AskedPeriod, from: string, to: string, employeeId?: string): Promise<Row[] | null> => {
    const source = sources.find((item) => item.key === key);
    if (!source) return null;
    const startedAt = Date.now();
    const result = await source.run(user, { tu_ngay: from, den_ngay: to, employeeId }).catch(() => null);
    if (!result || !("rows" in result) || result.truncatedAtSource) return null;
    calls.push({ source: key, args: { ...(typeof period === "string" ? { ky: period } : { tu_ngay: from, den_ngay: to }), tra_san: true, ...(employeeId ? { nhan_vien: "tôi" } : {}) }, ok: true, rows: result.rows.length, ms: Date.now() - startedAt });
    return result.rows;
  };

  const section = async (period: AskedPeriod, employeeId?: string): Promise<string> => {
    const range = typeof period === "string" ? anchors[period] : [period.from, period.to];
    const [from, to] = Array.isArray(range) ? range : [range, range];
    const label = typeof period === "string" ? `${PERIOD_LABELS[period]} ` : "";
    const [leaves, outs] = await Promise.all([rowsOf("don_nghi_phep", period, from, to, employeeId), rowsOf("don_ra_ngoai", period, from, to, employeeId)]);
    if (!leaves && !outs) return "";
    const showNames = wide && !employeeId;
    const scope = showNames ? `phạm vi: ${getUserDataScopeLabel(user)}` : wide ? "chỉ của CHÍNH người hỏi" : "chỉ của CHÍNH người hỏi (tài khoản này không xem được đơn người khác)";
    const of = (rows: Row[] | null, name: string) => (rows ?? []).filter((row) => row.nhan_vien === name);
    const named = showNames ? namedPeople(question, [...(leaves ?? []), ...(outs ?? [])]) : [];
    return [
      `* ${label}(${from === to ? dmy(from) : `${dmy(from)} → ${dmy(to)}`}), ${scope}:`,
      ...(leaves ? describeLeaves(leaves, showNames) : []),
      ...(outs ? describeOutOffice(outs, showNames) : []),
      // Số liệu đủ của người được hỏi đích danh (bảng xếp hạng chỉ có nhóm đầu).
      ...named.flatMap((name) => [
        `+ RIÊNG ${name}, cùng kỳ:`,
        ...(leaves ? describeLeaves(of(leaves, name), false) : []),
        ...(outs ? describeOutOffice(of(outs, name), false) : []),
      ]),
    ].join("\n");
  };

  const sections = await Promise.all(periods.flatMap((period) => [section(period), ...(wide && self ? [section(period, user.id)] : [])]));
  const text = sections.filter(Boolean).join("\n");
  return text ? { text, calls } : null;
}
