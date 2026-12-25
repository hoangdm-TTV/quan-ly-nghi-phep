export type LeaveActionState = {
  success?: boolean;
  error?: string;
  /** Huỷ bản cập nhật: đơn được khôi phục (không bị xoá). */
  revisionCancelled?: boolean;
};

export type LeaveNoticeExceptionActionState = {
  success?: string;
  error?: string;
};
