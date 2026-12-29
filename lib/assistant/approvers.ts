import { query } from "@/lib/db/pool";
import { canApproveOutOfficeRequests, canApproveWorkflowRequests, hasRole } from "@/lib/auth/roles";
import { hasActiveManagerForDepartment } from "@/lib/db/queries/users";
import { evaluateLeaveApproval } from "@/lib/leave/workflow";
import { evaluateOutOfficeApproval } from "@/lib/out-office/workflow";
import type { SafeUser } from "@/lib/types/user";

/**
 * Ai duyệt được đơn của người hỏi — tính bằng CHÍNH các hàm kiểm tra quyền mà nút Duyệt dùng
 * (evaluateOutOfficeApproval / evaluateLeaveApproval + canApprove*), chạy với từng người có quyền duyệt trong DB.
 * Nhờ vậy câu trả lời luôn khớp luồng duyệt thật, kể cả duyệt đè của Giám đốc/Admin, và đổi theo DB
 * (gán quản lý, team phụ trách, vai trò) mà không phải sửa lời dặn.
 */

type Approver = { name: string; position: string | null; why: string };
export type ApproverContext = {
  /** Ra ngoài / Về sớm: một lần duyệt. */
  outOffice: Approver[];
  /** Nghỉ phép ≤ 1 ngày và tổng tháng ≤ 1 ngày: một lần duyệt. */
  leaveSingle: Approver[];
  /** Nghỉ phép cần Giám đốc: cấp 1 (đơn đang Chờ duyệt). */
  leaveStep1: Approver[];
  /** Nghỉ phép cần Giám đốc: cấp cuối (đơn đang Chờ Giám đốc duyệt). */
  leaveStep2: Approver[];
  hasManager: boolean;
  /** Tên quản lý trực tiếp, để trả lời "quản lý của tôi là ai" kể cả khi người đó không duyệt được. */
  managerName: string | null;
};

const CACHE_MS = 5 * 60_000;
const cache = new Map<string, { value: ApproverContext; expiresAt: number }>();

const APPROVER_ROLES = ["ADMIN", "DIRECTOR", "MANAGER", "TEAM_LEAD"];

/** Người có thể duyệt (theo vai trò) + quản lý trực tiếp, dạng SafeUser đủ led_team_ids như getSafeUserById. */
async function loadCandidates(managerId: string | null): Promise<SafeUser[]> {
  const { rows } = await query<SafeUser>(
    `SELECT u.id, u.email, u.full_name, u.role, u.roles, u.position, u.department_id, d.name AS department_name,
            u.team_id, t.name AS team_name,
            COALESCE(lt.ids, ARRAY[]::text[]) AS led_team_ids, COALESCE(lt.names, ARRAY[]::text[]) AS led_team_names,
            u.manager_id, u.is_active, u.employment_status
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN teams t ON t.id = u.team_id
       LEFT JOIN LATERAL (
         SELECT array_agg(tm.id::text ORDER BY tm.name) AS ids, array_agg(tm.name::text ORDER BY tm.name) AS names
           FROM team_leads tl JOIN teams tm ON tm.id = tl.team_id WHERE tl.user_id = u.id
       ) lt ON TRUE
      WHERE u.is_active AND (u.roles::text[] && $1::text[] OR u.id = $2::uuid)
      ORDER BY u.full_name`,
    [APPROVER_ROLES, managerId],
  );
  return rows;
}

/** Vì sao người này duyệt được (đọc từ quan hệ thật trong DB). */
function reason(approver: SafeUser, applicant: SafeUser, action: string | undefined): string {
  if (action === "APPROVED_ADMIN") return "Admin, duyệt đè được mọi đơn đang chờ";
  if (action === "APPROVED_DIRECTOR") return "Giám đốc, duyệt đè được đơn đang chờ của nhân viên";
  if (applicant.manager_id === approver.id) return "Quản lý trực tiếp (được gán trong hồ sơ)";
  if (hasRole(approver, "TEAM_LEAD") && applicant.team_id && approver.led_team_ids?.includes(applicant.team_id)) {
    return `Trưởng nhóm phụ trách team ${applicant.team_name ?? ""}`.trim();
  }
  return "có quyền duyệt";
}

export async function getApproverContext(applicant: SafeUser): Promise<ApproverContext> {
  const key = `${applicant.id}:${applicant.manager_id ?? ""}:${applicant.team_id ?? ""}:${applicant.roles.join(",")}`;
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  const [candidates, deptHasManager] = await Promise.all([
    loadCandidates(applicant.manager_id),
    hasActiveManagerForDepartment(applicant.department_id),
  ]);
  const value: ApproverContext = { outOffice: [], leaveSingle: [], leaveStep1: [], leaveStep2: [], hasManager: Boolean(applicant.manager_id && applicant.manager_id !== applicant.id), managerName: candidates.find((item) => item.id === applicant.manager_id && item.id !== applicant.id)?.full_name ?? null };
  const entry = (approver: SafeUser, action?: string): Approver => ({
    name: approver.full_name,
    position: approver.position,
    why: reason(approver, applicant, action),
  });

  for (const approver of candidates) {
    if (approver.id === applicant.id) continue;
    if (canApproveOutOfficeRequests(approver)) {
      const result = evaluateOutOfficeApproval(approver, applicant, "PENDING");
      if (result.allowed) value.outOffice.push(entry(approver, result.action));
    }
    if (canApproveWorkflowRequests(approver)) {
      // Cùng cách tính directorDirectApproval như approveLeaveRequestAction.
      const direct = hasRole(approver, "DIRECTOR") && !deptHasManager;
      const single = evaluateLeaveApproval(approver, applicant, "PENDING", false, direct);
      if (single.allowed) value.leaveSingle.push(entry(approver, single.action));
      const step1 = evaluateLeaveApproval(approver, applicant, "PENDING", true, direct);
      if (step1.allowed) {
        const finishes = step1.nextStatus !== "APPROVED_BY_LEAD";
        value.leaveStep1.push({ ...entry(approver, step1.action), why: `${reason(approver, applicant, step1.action)}${finishes ? " — duyệt xong là hoàn tất luôn" : " — duyệt xong chuyển Giám đốc"}` });
      }
      const step2 = evaluateLeaveApproval(approver, applicant, "APPROVED_BY_LEAD", true, direct);
      if (step2.allowed) value.leaveStep2.push(entry(approver, step2.action));
    }
  }
  // Người nên liên hệ trước đứng đầu: quản lý trực tiếp → trưởng nhóm → Giám đốc → Admin.
  const rank = ({ why }: Approver) => ["Quản lý trực tiếp", "Trưởng nhóm", "Giám đốc", "Admin"].findIndex((prefix) => why.startsWith(prefix)) + 1 || 9;
  for (const approvers of [value.outOffice, value.leaveSingle, value.leaveStep1, value.leaveStep2]) approvers.sort((a, b) => rank(a) - rank(b));
  if (cache.size > 500) cache.clear();
  cache.set(key, { value, expiresAt: Date.now() + CACHE_MS });
  return value;
}

const list = (items: Approver[]) =>
  items.length
    ? items.map((item) => `  - ${item.name}${item.position ? ` (${item.position})` : ""}: ${item.why}`).join("\n")
    : "  - (không có ai — báo Admin/nhân sự)";

/** Đoạn "NGƯỜI DUYỆT ĐƠN CỦA NGƯỜI HỎI" trong lời dặn (danh sách đầy đủ, đã tính theo luồng duyệt thật). */
export function formatApprovers(context: ApproverContext): string {
  return [
    `(Tính từ DB theo đúng luồng duyệt của app; chỉ những người này bấm Duyệt được. Ai duyệt trước thì đơn đi tiếp.)`,
    context.managerName ? `- Quản lý trực tiếp của người hỏi: ${context.managerName}.` : "",
    context.hasManager ? "" : "- Người hỏi CHƯA được gán quản lý trực tiếp: không gửi được đơn nghỉ phép/ra ngoài/về sớm cho tới khi Admin gán.",
    `- Đơn Ra ngoài / Về sớm (một lần duyệt):\n${list(context.outOffice)}`,
    `- Đi muộn: không ai duyệt (tự Đã ghi nhận), chỉ thông báo cho quản lý trực tiếp và trưởng nhóm.`,
    `- Đơn nghỉ phép ≤ 1 ngày và tổng tháng ≤ 1 ngày (một lần duyệt):\n${list(context.leaveSingle)}`,
    `- Đơn nghỉ phép > 1 ngày hoặc làm tổng tháng vượt 1 ngày — cấp 1 (đơn đang Chờ duyệt):\n${list(context.leaveStep1)}`,
    `  Cấp cuối (đơn đang Chờ Giám đốc duyệt):\n${list(context.leaveStep2)}`,
  ].filter(Boolean).join("\n");
}
