import { query } from "@/lib/db/pool";
import { buildReportDataScope, getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { normalizeNameSearch, rankByName } from "@/lib/search/name-search";
import type { SafeUser } from "@/lib/types/user";
import {
  OUT_OFFICE_KIND_FILTERS,
  STATUS_FILTERS,
  aggregate,
  dateRange,
  fitResult,
  vnToday,
  type Aggregation,
  type DataSource,
  type SourceParams,
} from "@/lib/assistant/catalog";
import { dateAnchors } from "@/lib/assistant/system-prompt";

/**
 * Công cụ DUY NHẤT của trợ lý: tra_cuu(nguon: enum, …). Một công cụ dạng enum gọn hơn
 * khai báo mỗi nguồn một công cụ và thêm nguồn mới không phải sửa khai báo.
 * Lỗi trả về dạng { _loi } (không ném) để AI đọc, sửa tham số và gọi lại.
 */

export const TOOL_NAME = "tra_cuu";
/** Kết quả mỗi lần tra tối đa bấy nhiêu ký tự gửi lại AI. */
export const MAX_RESULT_CHARS = 50_000;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/** Kỳ có tên: máy chủ tự đổi ra ngày (model nhỏ hay chép sai năm khi tự điền tu_ngay/den_ngay). */
export const PERIODS = ["hom_nay", "hom_qua", "ngay_mai", "sap_toi", "tuan_nay", "tuan_truoc", "tuan_sau", "thang_nay", "thang_truoc", "thang_sau", "nam_nay", "nam_truoc"] as const;
const SELF_WORDS = new Set(["toi", "minh", "ban than", "cua toi", "em", "chinh toi"]);

/** Khai báo hàm cho Gemini (schema dạng OpenAPI). `nguon` chỉ gồm nguồn người hỏi được dùng. */
export function toolDeclaration(sources: DataSource[]) {
  const filterOps = ["bang", "khac", "chua", "trong", "lon_hon", "nho_hon", "co_gia_tri"];
  return {
    name: TOOL_NAME,
    description: "Tra dữ liệu chỉ đọc của ứng dụng trong phạm vi quyền của người hỏi. Có thể gọi nhiều lần song song cho nhiều nguồn/khoảng ngày.",
    parameters: {
      type: "OBJECT",
      properties: {
        nguon: { type: "STRING", enum: sources.map((source) => source.key), description: "Nguồn dữ liệu (xem danh sách trong lời dặn)." },
        ky: { type: "STRING", enum: [...PERIODS], description: "Kỳ có tên (sap_toi = 7 ngày tới) — ƯU TIÊN dùng thay cho tu_ngay/den_ngay; máy chủ tự đổi ra ngày (và năm cho so_du_phep/ngay_le)." },
        tu_ngay: { type: "STRING", description: "Ngày bắt đầu YYYY-MM-DD, chỉ khi kỳ không có trong ky (vd. ngày cụ thể, tháng 3)." },
        den_ngay: { type: "STRING", description: "Ngày kết thúc YYYY-MM-DD; luôn gửi cùng tu_ngay (một ngày thì bằng tu_ngay)." },
        trang_thai: { type: "STRING", enum: [...STATUS_FILTERS], description: "Mặc định hieu_luc (không tính đơn bị từ chối/đã hủy)." },
        loai: { type: "STRING", enum: [...OUT_OFFICE_KIND_FILTERS], description: "Chỉ cho don_ra_ngoai." },
        nam: { type: "INTEGER", description: "Năm, cho so_du_phep / ngay_le." },
        tu_khoa: { type: "STRING", description: "Từ khoá tìm tài liệu, cho tai_lieu." },
        nhan_vien: { type: "STRING", description: "Họ tên (hoặc một phần) của 1 nhân viên; \"tôi\" = người hỏi. Máy chủ tự đổi tên thành nhân viên cụ thể." },
        tong_hop: {
          type: "OBJECT",
          description: "Bắt buộc dùng khi cần đếm, cộng, xếp hạng: máy chủ tính chính xác thay cho bạn.",
          properties: {
            loc: {
              type: "ARRAY",
              description: "Lọc dòng theo trường (AND).",
              items: {
                type: "OBJECT",
                properties: {
                  truong: { type: "STRING" },
                  so_sanh: { type: "STRING", enum: filterOps },
                  gia_tri: { type: "STRING", description: "Với 'trong' là danh sách cách nhau bằng dấu phẩy. Ngày dạng DD/MM/YYYY." },
                },
                required: ["truong", "so_sanh"],
              },
            },
            nhom_theo: { type: "ARRAY", items: { type: "STRING" }, description: "Nhóm theo các trường; mỗi nhóm có so_dong, so_nguoi và tong_<trường cộng>." },
            cong: { type: "ARRAY", items: { type: "STRING" }, description: "Các trường số cần cộng (vd. so_ngay, phut_tang_ca)." },
            sap_xep: {
              type: "OBJECT",
              properties: { truong: { type: "STRING", description: "vd. so_dong, tong_so_ngay, ngay" }, giam_dan: { type: "BOOLEAN" } },
              required: ["truong"],
            },
            gioi_han: { type: "INTEGER", description: "Số dòng/nhóm tối đa trả về (vd. top 5)." },
            chi_dem: { type: "BOOLEAN", description: "true = chỉ trả số đếm/tổng, không kèm danh sách dòng." },
          },
        },
      },
      required: ["nguon"],
    },
  };
}

export type ToolArgs = {
  nguon?: string;
  ky?: string;
  tu_ngay?: string;
  den_ngay?: string;
  trang_thai?: string;
  loai?: string;
  nam?: number;
  tu_khoa?: string;
  nhan_vien?: string;
  tong_hop?: Aggregation;
};

export type ToolCallLog = {
  source: string;
  args: Record<string, unknown>;
  ok: boolean;
  rows?: number;
  ms: number;
  error?: string;
  truncated?: boolean;
};

/** Đổi tên nhân viên thành id, chỉ tìm trong phạm vi người hỏi được xem. */
async function resolveEmployee(user: SafeUser, name: string): Promise<{ id: string; name: string } | { _loi: string }> {
  const normalized = normalizeNameSearch(name);
  if (SELF_WORDS.has(normalized)) return { id: user.id, name: user.full_name };
  const scope = buildReportDataScope(user, "u");
  const res = await query<{ id: string; full_name: string; dept: string | null; employee_code: string | null }>(
    `SELECT u.id, u.full_name, d.name AS dept, u.employee_code
       FROM users u LEFT JOIN departments d ON d.id = u.department_id
      WHERE ${scope.whereSql}`,
    scope.params,
  );
  const exact = res.rows.filter((row) => normalizeNameSearch(row.full_name) === normalized);
  const candidates = exact.length ? exact : rankByName(res.rows, name, (row) => row.full_name, (row) => row.employee_code ?? "");
  if (candidates.length === 1) return { id: candidates[0].id, name: candidates[0].full_name };
  if (candidates.length === 0) {
    return { _loi: `Không tìm thấy nhân viên '${name}' trong phạm vi người hỏi được xem. Báo người dùng kiểm tra lại tên; không đoán.` };
  }
  const list = candidates.slice(0, 8).map((row) => `${row.full_name} (${row.dept ?? "Chưa phân bổ"})`).join(", ");
  return { _loi: `Có ${candidates.length} người khớp '${name}': ${list}${candidates.length > 8 ? "…" : ""}. Hỏi lại người dùng muốn xem ai, hoặc gọi lại với họ tên đầy đủ.` };
}

/** Tham số nguồn không dùng thì bỏ qua (kèm ghi chú) thay vì báo lỗi, để AI khỏi mất một vòng gọi lại. */
function unusedParams(source: DataSource, args: ToolArgs): string[] {
  return (["tu_ngay", "den_ngay", "trang_thai", "loai", "nam", "tu_khoa", "nhan_vien"] as const)
    .filter((key) => args[key] !== undefined && args[key] !== "" && !source.params.includes(key));
}

const KNOWN_ARGS = new Set(["nguon", "ky", "tu_ngay", "den_ngay", "trang_thai", "loai", "nam", "tu_khoa", "nhan_vien", "tong_hop"]);

const FILTER_OPS = new Set(["bang", "khac", "chua", "trong", "lon_hon", "nho_hon", "co_gia_tri"]);

/**
 * Model nhỏ hay gửi `loc` dạng chuỗi: ["team,bang,Team A"] hoặc ["phut_tang_ca","lon_hon","0"].
 * Đổi về dạng object chuẩn khi đọc chắc chắn được; không chắc thì giữ nguyên để báo lỗi.
 */
function normalizeFilters(spec: Aggregation | undefined): Aggregation | undefined {
  const loc = spec?.loc as unknown;
  if (!Array.isArray(loc) || !loc.some((item) => typeof item === "string")) return spec;
  const strings = loc.filter((item): item is string => typeof item === "string");
  const fromTriple = (parts: string[]) =>
    parts.length >= 2 && FILTER_OPS.has(parts[1].trim()) ? { truong: parts[0].trim(), so_sanh: parts[1].trim() as never, gia_tri: parts.slice(2).join(",").trim() || undefined } : null;
  let parsed: Array<ReturnType<typeof fromTriple>>;
  if (strings.every((item) => item.includes(","))) parsed = strings.map((item) => fromTriple(item.split(",")));
  else if (strings.length % 3 === 0) parsed = Array.from({ length: strings.length / 3 }, (_, i) => fromTriple(strings.slice(i * 3, i * 3 + 3)));
  else if (strings.length === 2) parsed = [fromTriple(strings)];
  else return spec;
  const objects = loc.filter((item) => typeof item === "object" && item !== null) as NonNullable<Aggregation["loc"]>;
  return parsed.every(Boolean) ? { ...spec, loc: [...objects, ...(parsed as NonNullable<Aggregation["loc"]>)] } : spec;
}

function validateAggregation(spec: unknown): string | null {
  if (spec === undefined) return null;
  if (typeof spec !== "object" || spec === null || Array.isArray(spec)) return "tong_hop phải là object.";
  const { loc, nhom_theo, cong } = spec as Aggregation;
  if (loc !== undefined && (!Array.isArray(loc) || loc.some((item) => typeof item !== "object" || item === null || typeof item.truong !== "string" || typeof item.so_sanh !== "string"))) {
    return 'tong_hop.loc phải là mảng object, vd. [{"truong":"phut_tang_ca","so_sanh":"lon_hon","gia_tri":"0"}].';
  }
  // Thiếu gia_tri thì bộ lọc khớp rỗng → AI kết luận sai "không có ai". Báo lỗi để AI gọi lại cho đúng.
  const missing = (loc ?? []).find((item) => item.so_sanh !== "co_gia_tri" && !String(item.gia_tri ?? "").trim());
  if (missing) {
    return `Bộ lọc '${missing.truong} ${missing.so_sanh}' thiếu gia_tri. Đếm theo nhiều loại thì bỏ loc, dùng nhom_theo ["${missing.truong}"]; lọc nhiều giá trị thì so_sanh "trong" với gia_tri "A,B".`;
  }
  for (const [name, value] of [["nhom_theo", nhom_theo], ["cong", cong]] as const) {
    if (value !== undefined && (!Array.isArray(value) || value.some((item) => typeof item !== "string"))) return `tong_hop.${name} phải là mảng tên trường.`;
  }
  return null;
}

function validate(source: DataSource, args: ToolArgs): string | null {
  for (const key of ["tu_ngay", "den_ngay"] as const) {
    if (args[key] && !DATE_PATTERN.test(args[key]!)) return `${key} phải dạng YYYY-MM-DD.`;
  }
  if (args.trang_thai && !(STATUS_FILTERS as readonly string[]).includes(args.trang_thai)) return "trang_thai không hợp lệ.";
  if (args.loai && !(OUT_OFFICE_KIND_FILTERS as readonly string[]).includes(args.loai)) return "loai không hợp lệ.";
  if (args.nam !== undefined && (!Number.isInteger(args.nam) || args.nam < 2000 || args.nam > 2200)) return "nam không hợp lệ.";
  // Chỉ nhan_vien là thay đổi ý nghĩa câu hỏi: nguồn không lọc theo người được thì báo, không lặng lẽ trả cả danh sách.
  if (args.nhan_vien?.trim() && !source.params.includes("nhan_vien")) return `Nguồn ${source.key} không lọc theo nhân viên.`;
  return validateAggregation(args.tong_hop);
}

/** "Đi muộn", "đi-muộn", "Chờ duyệt" → di_muon, cho_duyet: model nhỏ hay gửi nhãn thay vì mã, sửa luôn để khỏi tốn một vòng gọi lại. */
function toCode(value: string | undefined, allowed: readonly string[]): string | undefined {
  if (!value || allowed.includes(value)) return value;
  const code = value.toLocaleLowerCase("vi").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim().replace(/[^a-z0-9]+/g, "_");
  return allowed.includes(code) ? code : value;
}

/**
 * Model hay chỉ gửi tu_ngay cho "tuần trước"/"tuần này": hiểu là hết tuần đó. Trước đây tra lố tới cuối tháng
 * trong khi câu trả lời vẫn ghi là "tuần trước". Ngày 01 để nguyên (dateRange hiểu là cả tháng); ngày khác cũng vậy
 * vì kết quả có ky_da_tra cho biết khoảng đã tra.
 */
function impliedEnd(from: string): string | undefined {
  if (from.endsWith("-01")) return undefined;
  const { hom_nay, hom_qua, ngay_mai, ...ranges } = dateAnchors();
  if ([hom_nay, hom_qua, ngay_mai].includes(from)) return from;
  return [ranges.tuan_truoc, ranges.tuan_nay, ranges.tuan_sau].find(([start]) => start === from)?.[1];
}

/** Chạy 1 lần gọi công cụ: kiểm tra → đổi tên → truy vấn trong phạm vi → tổng hợp → cắt gọn. */
export async function runTool(user: SafeUser, sources: DataSource[], rawArgs: ToolArgs): Promise<{ result: Record<string, unknown>; log: ToolCallLog }> {
  const startedAt = Date.now();
  const args: ToolArgs = {
    ...rawArgs,
    nam: rawArgs.nam === undefined ? undefined : Number(rawArgs.nam),
    loai: toCode(rawArgs.loai, OUT_OFFICE_KIND_FILTERS),
    trang_thai: toCode(rawArgs.trang_thai, STATUS_FILTERS),
    tong_hop: normalizeFilters(rawArgs.tong_hop),
  };
  // Kỳ có tên thắng ngày tự điền: luôn đúng theo giờ Việt Nam.
  let periodNote: string | undefined;
  const period = toCode(rawArgs.ky, PERIODS);
  if (period && (PERIODS as readonly string[]).includes(period)) {
    const range = dateAnchors()[period as (typeof PERIODS)[number]];
    const [from, to] = Array.isArray(range) ? range : [range, range];
    args.tu_ngay = from;
    args.den_ngay = to;
    if (period === "nam_nay" || period === "nam_truoc") args.nam = Number(from.slice(0, 4));
    periodNote = `${from.split("-").reverse().join("/")} → ${to.split("-").reverse().join("/")}`;
  } else if (rawArgs.ky) {
    return {
      result: { _loi: `ky '${rawArgs.ky}' không hợp lệ; dùng một trong: ${PERIODS.join(", ")} hoặc tu_ngay/den_ngay.` },
      log: { source: rawArgs.nguon ?? "?", args: { ...rawArgs }, ok: false, ms: 0, error: "ky" },
    };
  }
  delete args.ky;
  if (args.tu_ngay && !args.den_ngay && DATE_PATTERN.test(args.tu_ngay)) args.den_ngay = impliedEnd(args.tu_ngay);
  const source = sources.find((item) => item.key === args.nguon);
  const logArgs = Object.fromEntries(Object.entries(args).filter(([key]) => key !== "nguon"));
  const fail = (message: string) => ({
    result: { _loi: message },
    log: { source: args.nguon ?? "?", args: logArgs, ok: false, ms: Date.now() - startedAt, error: message },
  });
  if (!source) return fail(`Nguồn '${args.nguon}' không có hoặc người hỏi không có quyền xem.`);
  // Tên tham số sai (vd. "ngay": 2027) mà lặng lẽ bỏ qua thì kết quả là của kỳ khác → báo để AI gọi lại.
  const unknownArgs = Object.keys(rawArgs).filter((key) => !KNOWN_ARGS.has(key));
  if (unknownArgs.length) return fail(`Không có tham số: ${unknownArgs.join(", ")}. Nguồn này nhận: ${source.params.join(", ")}.`);
  const problem = validate(source, args);
  if (problem) return fail(problem);

  try {
    const ignored = unusedParams(source, args);
    const arg = <K extends keyof ToolArgs>(key: K) => (ignored.includes(key as never) ? undefined : args[key]);
    const params: SourceParams = {
      tu_ngay: arg("tu_ngay"),
      den_ngay: arg("den_ngay"),
      trang_thai: arg("trang_thai") as SourceParams["trang_thai"],
      loai: arg("loai") as SourceParams["loai"],
      nam: arg("nam"),
      tu_khoa: arg("tu_khoa"),
    };
    let employeeName: string | undefined;
    if (args.nhan_vien?.trim()) {
      const employee = await resolveEmployee(user, args.nhan_vien.trim());
      if ("_loi" in employee) return fail(employee._loi);
      params.employeeId = employee.id;
      employeeName = employee.name;
    }

    const output = await source.run(user, params);
    if ("text" in output) {
      return {
        result: { noi_dung: output.text.slice(0, MAX_RESULT_CHARS) },
        log: { source: source.key, args: logArgs, ok: true, ms: Date.now() - startedAt },
      };
    }
    const aggregated = aggregate(output.rows, args.tong_hop);
    if ("_loi" in aggregated) return fail(String(aggregated._loi));
    const meta: Record<string, unknown> = {};
    // Kết quả rỗng không có nghĩa "cả công ty không ai" khi người hỏi chỉ xem được một phần.
    if (source.key !== "ngay_le") {
      const scope = getUserDataScopeLabel(user);
      meta.pham_vi_xem = scope === "Cá nhân" ? "Cá nhân — chỉ có đơn/số liệu của chính người hỏi" : scope;
    }
    if (employeeName) meta.nhan_vien_da_chon = employeeName;
    // Luôn báo lại khoảng ngày THỰC SỰ đã tra để AI nêu đúng kỳ và không kết luận vượt khoảng đó.
    if (source.params.includes("tu_ngay")) {
      const [from, to] = dateRange(params);
      meta.ky_da_tra = `${from.split("-").reverse().join("/")} → ${to.split("-").reverse().join("/")}`;
    } else if (periodNote && source.params.includes("nam")) {
      meta.ky_da_tra = periodNote;
    } else if (source.params.includes("nam")) {
      meta.nam_da_tra = params.nam ?? Number(vnToday().slice(0, 4));
    }
    if (ignored.length) meta._bo_qua_tham_so = ignored.join(", ");
    if (output.truncatedAtSource) meta._cat_bot = true;
    const result = fitResult({ ...meta, ...aggregated }, MAX_RESULT_CHARS);
    return {
      result,
      log: {
        source: source.key,
        args: logArgs,
        ok: true,
        rows: output.rows.length,
        ms: Date.now() - startedAt,
        truncated: Boolean(result._cat_bot) || undefined,
      },
    };
  } catch (error) {
    console.error("[Assistant] Tool failed", { source: source.key, message: error instanceof Error ? error.message : String(error) });
    return fail("Lỗi truy vấn dữ liệu. Thử lại một lần; nếu vẫn lỗi, báo người dùng chưa tra được.");
  }
}
