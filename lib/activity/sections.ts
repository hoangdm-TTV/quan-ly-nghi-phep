/** Các mục của app được ghi nhận "đã mở trong ngày"; phải khớp CHECK ở migration 027. */
export const ACTIVITY_SECTIONS = [
  "HOME",
  "LEAVE",
  "OUT_OFFICE",
  "APPROVALS",
  "REPORTS",
  "TIMESHEET",
  "EMPLOYEES",
  "HOLIDAYS",
  "PROFILE",
  "ADMIN",
] as const;

export type ActivitySection = (typeof ACTIVITY_SECTIONS)[number];

export const ACTIVITY_SECTION_LABELS: Record<ActivitySection, string> = {
  HOME: "Tổng quan",
  LEAVE: "Nghỉ phép",
  OUT_OFFICE: "Ra ngoài",
  APPROVALS: "Duyệt / xác nhận đơn",
  REPORTS: "Báo cáo",
  TIMESHEET: "Bảng công",
  EMPLOYEES: "Danh bạ",
  HOLIDAYS: "Ngày lễ",
  PROFILE: "Hồ sơ",
  ADMIN: "Quản trị",
};

const SECTION_BY_FIRST_SEGMENT = new Map<string, ActivitySection>(Object.entries<ActivitySection>({
  "": "HOME",
  leave: "LEAVE",
  "out-office": "OUT_OFFICE",
  approvals: "APPROVALS",
  dashboard: "REPORTS",
  reports: "REPORTS",
  timesheet: "TIMESHEET",
  employees: "EMPLOYEES",
  holidays: "HOLIDAYS",
  profile: "PROFILE",
  admin: "ADMIN",
}));

export function sectionOfPath(pathname: string): ActivitySection | null {
  const segment = pathname.split("/")[1] ?? "";
  return SECTION_BY_FIRST_SEGMENT.get(segment) ?? null;
}
