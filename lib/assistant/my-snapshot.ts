import { vnToday, type DataSource, type Row } from "@/lib/assistant/catalog";
import { addDays } from "@/lib/date-time";
import type { SafeUser } from "@/lib/types/user";

/**
 * Số liệu của CHÍNH người hỏi, tra sẵn mỗi câu hỏi (~10–50ms, chạy song song) và đặt cuối lời dặn.
 * Câu hỏi về bản thân ("tôi còn mấy ngày phép", "tháng này tôi đi muộn mấy lần", "đơn của tôi duyệt chưa",
 * "có đơn nào chờ tôi duyệt") trả lời ngay trong 1 vòng Gemini thay vì 2–3 vòng.
 * Dùng lại đúng các nguồn tra cứu (cùng phạm vi quyền, cùng cách tính) — không viết truy vấn riêng.
 * Nguồn bị Admin tắt thì không có trong `sources` → không tra sẵn.
 */

const MAX_LEAVES = 8;
const MAX_OUT_OFFICE = 12;
const MAX_QUEUE = 10;
/** Đơn cho ngày sắp tới (nghỉ đầu năm sau, về sớm tuần sau…) cũng phải thấy, không chỉ tới hôm nay/hết năm. */
const LOOK_AHEAD_DAYS = 90;

const pick = (sources: DataSource[], key: string) => sources.find((source) => source.key === key);

function rowsOf(result: Awaited<ReturnType<DataSource["run"]>> | null): Row[] {
  return result && "rows" in result ? result.rows : [];
}

function line(parts: Array<string | number | boolean | null | undefined>): string {
  return parts.filter((part) => part !== null && part !== undefined && part !== "").join(" · ");
}

export async function buildMySnapshot(user: SafeUser, sources: DataSource[]): Promise<string> {
  const today = vnToday();
  const year = Number(today.slice(0, 4));
  const monthStart = `${today.slice(0, 8)}01`;
  const yearEnd = `${year}-12-31`;
  const horizon = addDays(today, LOOK_AHEAD_DAYS);
  const self = { employeeId: user.id };
  const safe = (promise: Promise<Awaited<ReturnType<DataSource["run"]>>> | undefined) =>
    promise ? promise.catch(() => null) : Promise.resolve(null);

  const [balance, leaves, outs, queue, holidays, nextHolidays] = await Promise.all([
    safe(pick(sources, "so_du_phep")?.run(user, { ...self, nam: year })),
    safe(pick(sources, "don_nghi_phep")?.run(user, { ...self, tu_ngay: `${year}-01-01`, den_ngay: horizon > yearEnd ? horizon : yearEnd, trang_thai: "tat_ca" })),
    safe(pick(sources, "don_ra_ngoai")?.run(user, { ...self, tu_ngay: monthStart, den_ngay: horizon, trang_thai: "tat_ca" })),
    safe(pick(sources, "cho_toi_duyet")?.run(user, {})),
    safe(pick(sources, "ngay_le")?.run(user, { nam: year })),
    safe(pick(sources, "ngay_le")?.run(user, { nam: year + 1 })),
  ]);

  const out: string[] = [];

  const b = rowsOf(balance)[0];
  if (b) {
    out.push(b.phep_duoc_huong === null
      ? `- Phép năm ${year}: CHƯA được thiết lập số ngày được hưởng nên KHÔNG tính được số còn lại (không nói "còn 0"; báo người hỏi liên hệ Admin để được thiết lập); đã dùng/giữ chỗ ${b.da_dung_hoac_giu_cho} ngày.`
      : `- Phép năm ${year}: được hưởng ${b.phep_duoc_huong} ngày, đã dùng/giữ chỗ ${b.da_dung_hoac_giu_cho} (gồm đơn đang chờ), còn lại ${b.con_lai}.`);
  }

  if (leaves) {
    const rows = rowsOf(leaves);
    const recent = rows.slice(-MAX_LEAVES).reverse();
    out.push(`- Đơn nghỉ phép từ đầu năm ${year} đến nay và sắp tới (mọi trạng thái): ${rows.length} đơn${rows.length > MAX_LEAVES ? `, ${MAX_LEAVES} đơn gần nhất` : ""}${rows.length ? ":" : "."}`);
    for (const row of recent) {
      out.push(`  - ${line([`${row.tu_ngay}–${row.den_ngay}`, `${row.so_ngay} ngày`, row.trang_thai, row.nguoi_duyet ? `duyệt/xử lý: ${row.nguoi_duyet}` : null, row.ly_do ? `lý do: ${row.ly_do}` : null])}`);
    }
  }

  if (outs) {
    const all = rowsOf(outs);
    const isoDate = (row: Row) => String(row.ngay).split("/").reverse().join("-");
    const rows = all.filter((row) => isoDate(row) <= today);
    const upcoming = all.filter((row) => isoDate(row) > today);
    const describe = (row: Row) =>
      `  - ${line([row.ngay, row.loai, row.loai === "Ra ngoài" ? row.muc_dich : null, row.gio_dang_ky, row.trang_thai, row.nguoi_duyet ? `duyệt: ${row.nguoi_duyet}` : null, row.phut_tang_ca ? `tăng ca ${row.phut_tang_ca} phút` : null, row.ve_muon ? "về muộn" : null])}`;
    const count = (kind: string, valid = true) =>
      rows.filter((row) => row.loai === kind && (!valid || !["Đã từ chối", "Đã hủy"].includes(String(row.trang_thai)))).length;
    out.push(`- Tháng này (${monthStart.split("-").reverse().join("/")} → hôm nay), không tính đơn bị từ chối/đã hủy: Đi muộn ${count("Đi muộn")} lần, Về sớm ${count("Về sớm")} lần, Ra ngoài ${count("Ra ngoài")} lần. Tổng ${rows.length} đơn mọi trạng thái${rows.length > MAX_OUT_OFFICE ? `, ${MAX_OUT_OFFICE} đơn gần nhất` : ""}${rows.length ? ":" : "."}`);
    out.push(...rows.slice(-MAX_OUT_OFFICE).reverse().map(describe));
    if (upcoming.length) {
      out.push(`- Đơn ra ngoài/về sớm/đi muộn cho ngày SẮP TỚI: ${upcoming.length} đơn:`, ...upcoming.slice(0, MAX_OUT_OFFICE).map(describe));
    }
  }

  if (queue) {
    const rows = rowsOf(queue);
    out.push(`- Đơn đang chờ CHÍNH người hỏi duyệt: ${rows.length}${rows.length ? ":" : "."}`);
    for (const row of rows.slice(0, MAX_QUEUE)) {
      out.push(`  - ${line([row.loai_don, row.nhan_vien, row.thoi_gian, row.so_ngay_hoac_gio, row.trang_thai])}`);
    }
    if (rows.length > MAX_QUEUE) out.push(`  - … còn ${rows.length - MAX_QUEUE} đơn (tra cho_toi_duyet để xem hết).`);
  }

  const isoCell = (cell: unknown) => String(cell).split("/").reverse().join("-");
  const comingHolidays = [...rowsOf(holidays), ...rowsOf(nextHolidays)]
    .filter((row, index, all) => isoCell(row.den_ngay) >= today && all.findIndex((item) => item.ten === row.ten && item.tu_ngay === row.tu_ngay) === index);
  if (comingHolidays.length) {
    out.push(`- Ngày lễ sắp tới (chung toàn công ty): ${comingHolidays.map((row) => `${row.ten} ${row.tu_ngay === row.den_ngay ? row.tu_ngay : `${row.tu_ngay} → ${row.den_ngay} (${daysBetween(isoCell(row.tu_ngay), isoCell(row.den_ngay))} ngày)`}`).join("; ")}.`);
  }

  return out.join("\n");
}

/** Số ngày tính cả hai đầu. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}
