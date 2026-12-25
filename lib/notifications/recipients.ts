import "server-only";
import { query } from "@/lib/db/pool";
import { needsDirectorDecision } from "@/lib/notifications/request-rules";
import type {
  LeaveInfo,
  OutOfficeInfo,
  RecipientContext,
  RecipientTable,
} from "@/lib/notifications/types";
import type { UserRole } from "@/lib/types/user";

type Id = string | null;
type Applicant = { employee_id: string; manager_id: Id };

/* ---------- Tìm người theo vai trò / phạm vi ---------- */

/** Người đang hoạt động có vai trò `role`. */
export async function getActiveIdsByRole(role: UserRole): Promise<string[]> {
  const result = await query<{ id: string }>(
    `SELECT id FROM users
      WHERE $1 = ANY(roles) AND is_active = TRUE AND employment_status = 'ACTIVE'`,
    [role],
  );
  return result.rows.map(({ id }) => id);
}

/** Quản lý trực tiếp đang hoạt động; rỗng nếu chưa gán hoặc tự quản lý mình. */
export async function getDirectManagerIds(request: Applicant): Promise<string[]> {
  if (!request.manager_id || request.manager_id === request.employee_id) return [];
  const result = await query<{ id: string }>(
    `SELECT id FROM users WHERE id = $1 AND is_active = TRUE AND employment_status = 'ACTIVE'`,
    [request.manager_id],
  );
  return result.rows.map(({ id }) => id);
}

/** Trưởng nhóm đang hoạt động cùng team với nhân viên (trừ chính nhân viên). */
export async function getTeamLeadIds(employeeId: string): Promise<string[]> {
  const result = await query<{ id: string }>(
    `SELECT DISTINCT tl.id
       FROM users e
       JOIN team_leads l ON l.team_id = e.team_id
       JOIN users tl ON tl.id = l.user_id
      WHERE e.id = $1
        AND 'TEAM_LEAD' = ANY(tl.roles) AND tl.is_active = TRUE
        AND tl.employment_status = 'ACTIVE' AND tl.id <> e.id`,
    [employeeId],
  );
  return result.rows.map(({ id }) => id);
}

/** Bỏ id trống, id trùng và các id trong `excluded`. */
function uniqueIds(ids: Id[], excluded: Id[] = []): string[] {
  return Array.from(
    new Set(ids.filter((id): id is string => Boolean(id) && !excluded.includes(id))),
  );
}

/* ---------- Quy tắc người nhận theo sự kiện ---------- */

const requester = async (request: Applicant) => [request.employee_id];

async function leaveApprovers(request: LeaveInfo): Promise<string[]> {
  const directors = async () =>
    uniqueIds(await getActiveIdsByRole("DIRECTOR"), [request.employee_id]);
  if (request.status === "APPROVED_BY_LEAD") return directors();
  const managers = await getDirectManagerIds(request);
  return needsDirectorDecision(request)
    ? uniqueIds([...managers, ...(await directors())])
    : managers;
}

async function outOfficeApprovers(request: OutOfficeInfo): Promise<string[]> {
  if (!request.manager_id || request.manager_id === request.employee_id) return [];
  const managers = await getDirectManagerIds(request);
  if (!managers.length) {
    console.warn("[Out Office Notification] Không tìm thấy người duyệt trực tiếp", {
      requestId: request.id,
      managerId: request.manager_id,
    });
  }
  return managers;
}

/** Giám đốc nhận để biết; quản lý trực tiếp đã có thông báo "cần duyệt" riêng. */
async function directorsForInfo(request: Applicant): Promise<string[]> {
  return uniqueIds(await getActiveIdsByRole("DIRECTOR"), [
    request.employee_id,
    request.manager_id,
  ]);
}

const allTeamLeads = (request: Applicant) => getTeamLeadIds(request.employee_id);

/** Tạo/sửa đơn: quản lý trực tiếp đã nhận thông báo "cần duyệt", không gửi trùng. */
const teamLeadsExceptManager = async (request: Applicant) =>
  uniqueIds(await getTeamLeadIds(request.employee_id), [request.manager_id]);

const TEAM_LEAD_RECIPIENTS = {
  TEAM_LEADS_CREATED: teamLeadsExceptManager,
  TEAM_LEADS_UPDATED: teamLeadsExceptManager,
  TEAM_LEADS_CANCELLED_BY_EMPLOYEE: allTeamLeads,
  TEAM_LEADS_REVISION_CANCELLED: allTeamLeads,
  TEAM_LEADS_CANCELLED_BY_ACCOUNTANT: allTeamLeads,
};

/** Đi muộn: báo quản lý trực tiếp, không có thì báo Giám đốc. */
async function lateArrivalWatchers(request: OutOfficeInfo): Promise<string[]> {
  if (request.request_kind !== "LATE_ARRIVAL" || request.status !== "RECORDED") return [];
  const managers = await getDirectManagerIds(request);
  if (managers.length) return managers;
  return uniqueIds(await getActiveIdsByRole("DIRECTOR"), [request.employee_id]);
}

/**
 * Người xác nhận về: Kế toán đang hoạt động (trừ chủ đơn).
 * Chủ đơn là Kế toán duy nhất → gửi cho người duyệt (Quản lý/Giám đốc).
 */
async function returnConfirmers(request: OutOfficeInfo): Promise<string[]> {
  const accountants = await getActiveIdsByRole("ACCOUNTANT");
  if (
    request.employee_roles.includes("ACCOUNTANT") &&
    accountants.length === 1 &&
    request.approver_id
  ) {
    const fallback = await query<{ id: string }>(
      `SELECT id FROM users
        WHERE id = $1
          AND roles && ARRAY['MANAGER', 'DIRECTOR']::character varying(20)[]
          AND is_active = TRUE AND employment_status = 'ACTIVE'`,
      [request.approver_id],
    );
    return fallback.rows.map(({ id }) => id);
  }
  return uniqueIds(accountants, [request.employee_id]);
}

/** Trưởng nhóm + Bảo vệ, thêm `extraIds`; trừ người nộp. */
async function earlyDepartureWatchers(
  request: OutOfficeInfo,
  extraIds: Id[],
): Promise<string[]> {
  const [security, teamLeads] = await Promise.all([
    getActiveIdsByRole("SECURITY"),
    getTeamLeadIds(request.employee_id),
  ]);
  return uniqueIds([...extraIds, ...teamLeads, ...security], [request.employee_id]);
}

/** Quản lý trực tiếp, các Trưởng nhóm khác và (đơn đã duyệt) Bảo vệ. */
async function teamLeadCancelWatchers(
  request: OutOfficeInfo,
  { actorId, includeSecurity }: RecipientContext,
): Promise<string[]> {
  const [security, teamLeads] = await Promise.all([
    includeSecurity ? getActiveIdsByRole("SECURITY") : [],
    getTeamLeadIds(request.employee_id),
  ]);
  return uniqueIds(
    [request.manager_id, ...teamLeads, ...security],
    [actorId, request.employee_id],
  );
}

export const LEAVE_RECIPIENTS: RecipientTable<"LEAVE"> = {
  APPROVERS_REVIEW_NEEDED: leaveApprovers,
  // Đơn cần Giám đốc quyết định: Giám đốc đã nhận thông báo "cần duyệt".
  DIRECTORS_NEW_REQUEST: async (request) =>
    needsDirectorDecision(request) ? [] : directorsForInfo(request),
  REQUESTER_WAITING_FOR_DOC: requester,
  REQUESTER_APPROVED_BY_LEAD: requester,
  REQUESTER_COMPLETED: requester,
  REQUESTER_REJECTED: requester,
  REQUESTER_REVISION_REJECTED: requester,
  REQUESTER_CANCELLED_BY_ACCOUNTANT: requester,
  ...TEAM_LEAD_RECIPIENTS,
};

export const OUT_OFFICE_RECIPIENTS: RecipientTable<"OUT_OFFICE"> = {
  APPROVERS_REVIEW_NEEDED: outOfficeApprovers,
  DIRECTORS_NEW_REQUEST: directorsForInfo,
  REQUESTER_APPROVED: requester,
  REQUESTER_COMPLETED: requester,
  REQUESTER_REJECTED: requester,
  REQUESTER_CANCELLED_BY_ACCOUNTANT: requester,
  REQUESTER_CANCELLED_BY_TEAM_LEAD: requester,
  OTHERS_CANCELLED_BY_TEAM_LEAD: teamLeadCancelWatchers,
  OTHERS_EARLY_DEPARTURE_CANCELLED: (request) =>
    earlyDepartureWatchers(request, [request.manager_id, request.approver_id]),
  // Đổi sang đơn ra ngoài: quản lý nhận thông báo "cần duyệt" riêng.
  OTHERS_EARLY_DEPARTURE_CONVERTED: (request) => earlyDepartureWatchers(request, []),
  MANAGER_LATE_ARRIVAL: lateArrivalWatchers,
  SECURITY_DEPARTURE_NEEDED: () => getActiveIdsByRole("SECURITY"),
  ACCOUNTANTS_RETURN_NEEDED: async (request) =>
    request.request_kind === "OUTING" && request.status === "APPROVED" && request.has_departed
      ? returnConfirmers(request)
      : [],
  ACCOUNTANTS_RETURN_PHOTO: async (request) =>
    request.return_method === "PHOTO" ? returnConfirmers(request) : [],
  ...TEAM_LEAD_RECIPIENTS,
};
