import type { UserRole } from "@/lib/types/user";
import type { OutOfficeReasonType, OutOfficeRequestKind, OutOfficeStatus } from "../workflow";

export interface OutOfficeDetail {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_email: string;
  employee_role: string;
  department_name: string | null;
  team_name: string | null;
  request_date: string;
  start_time: string;
  end_time: string;
  estimated_hours: number;
  request_kind: OutOfficeRequestKind;
  reason_type: OutOfficeReasonType;
  reason: string | null;
  status: OutOfficeStatus;
  approver_id: string | null;
  approver_name: string | null;
  rejection_reason: string | null;
  /** Chỉ có ở danh sách theo phạm vi: vai trò hệ thống và quản lý trực tiếp của người nộp. */
  applicant_roles?: UserRole[];
  applicant_manager_id?: string | null;
  applicant_team_id?: string | null;
  created_at: Date;
  updated_at: Date;
  actual_return_at?: string | null;
  return_document_file_name?: string | null;
  /** Lệch giờ về so với end_time (phút): > 0 trễ, < 0 sớm. */
  return_delta_minutes?: number | null;
  /** Lệch giờ ra so với start_time (phút): > 0 trễ, < 0 sớm. */
  departure_delta_minutes?: number | null;
  /** Thời gian thực tế Kế toán chốt = giờ xác nhận về − giờ xác nhận ra (phút). */
  actual_duration_minutes?: number | null;
  /** Giờ về dùng để tính (giờ chụp EXIF hợp lệ hoặc giờ xác nhận), giờ VN. */
  effective_return_at?: string | null;
  /** Về trễ có tính vào thống kê (sau giờ đăng ký, không muộn hơn 18:00). */
  return_counted_late?: boolean | null;
  /** Phút tăng ca sau 18:00 (đã giới hạn theo mức tối đa của nhân viên). */
  overtime_minutes?: number | null;
  overtime_cap_minutes?: number | null;
  /** Đơn tải ảnh thiếu giờ chụp hợp lệ hoặc lệch giờ tải > 30 phút. */
  return_time_warning?: boolean | null;
  actual_departure_at?: string | null;
  departure_confirmer_name?: string | null;
  /** Chỉ có ở chi tiết đơn: cách xác nhận về (ACCOUNTANT | PHOTO). */
  return_method?: "ACCOUNTANT" | "PHOTO" | null;
  has_return_photo?: boolean;
  /** Giờ chụp ảnh Timemark (giờ VN): từ EXIF, hoặc giờ in trên ảnh khi mất EXIF. */
  return_photo_taken_at?: string | null;
  /** Nguồn giờ chụp: EXIF | WATERMARK (chữ giờ in trên ảnh). */
  return_photo_time_source?: "EXIF" | "WATERMARK" | null;
  /** Lúc tải ảnh lên − lúc chụp (phút). */
  return_photo_gap_minutes?: number | null;
  return_photo_before_departure?: boolean | null;
}

export interface OutOfficeApprovalRecord {
  id: string;
  request_id: string;
  approver_id: string;
  approver_name: string;
  approver_role: string;
  action:
    | "APPROVED_LEAD"
    | "APPROVED_DIRECTOR"
    | "APPROVED_ADMIN"
    | "REJECTED"
    | "RETURN_CONFIRMED"
    | "RETURN_PHOTO"
    | "DEPARTURE_CONFIRMED";
  comment: string | null;
  created_at: Date;
}
