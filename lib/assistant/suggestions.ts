import { SafeUser } from "@/lib/types/user";
import { getLedTeamIds, hasRole } from "@/lib/auth/roles";

type SuggestionUser = Pick<SafeUser, "role" | "roles" | "led_team_ids" | "department_id">;

const PERSONAL = [
  "Tôi còn bao nhiêu ngày phép năm nay?",
  "Đơn của tôi đang ở trạng thái nào?",
  "Tháng này tôi đi muộn, về sớm, ra ngoài mấy lần?",
  "Tháng trước tôi nghỉ những ngày nào?",
];

const COMPANY = [
  "Hôm nay ai nghỉ, ai đi muộn, ai ra ngoài?",
  "Tự thống kê tuần này",
  "Có bao nhiêu đơn đang chờ duyệt?",
  "Tháng trước phòng nào nghỉ nhiều ngày nhất?",
];

const TEAM = [
  "Hôm nay ai trong nhóm nghỉ, đi muộn, ra ngoài?",
  "Tự thống kê tuần này",
  "Có bao nhiêu đơn đang chờ tôi duyệt?",
  "Tháng này ai về sớm nhiều nhất?",
];

const ACCOUNTANT = [
  "Tháng này ai tăng ca nhiều nhất?",
  "Tuần này có bao nhiêu lượt về muộn?",
  "Tự thống kê tháng này",
  "Hôm nay ai ra ngoài?",
];

/**
 * Câu hỏi gợi ý cho trợ lý theo vai trò. Khớp phạm vi số liệu với `hasWiderScope`
 * (lib/assistant/catalog.ts): người chỉ xem cá nhân thì chỉ gợi ý câu cá nhân.
 */
export function getAssistantSuggestions(user: SuggestionUser): string[] {
  if (hasRole(user, "ADMIN") || hasRole(user, "DIRECTOR")) return COMPANY;
  if (hasRole(user, "ACCOUNTANT")) return ACCOUNTANT;
  if ((hasRole(user, "MANAGER") && user.department_id) || getLedTeamIds(user).length > 0) return TEAM;
  return PERSONAL;
}
