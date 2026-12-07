/** Kết nối Zalo Bot: tài khoản cá nhân hoặc nhóm Zalo của dự án */
export enum ZaloLinkKind {
  User = 'user',
  Project = 'project',
}

/**
 * Loại thông báo gửi thêm qua Zalo cá nhân: chỉ việc CẦN LÀM, tránh làm phiền
 * (thông báo khác vẫn có trên web).
 */
export const ZALO_PERSONAL_NOTIFICATION_TYPES: string[] = [
  'task.created',
  'task.review_requested',
  'task.reviewed',
  'task.client_reviewed',
  'task.declined',
  'task.reschedule_requested',
  'task.reschedule_needs_supervisor',
  'task.reschedule_reviewed',
  'task.rescheduled',
  'project_cycle.delay_requested',
  'project_cycle.kpi_confirm_requested',
  'lead.created',
  // Nhắc việc tự động theo lịch
  'task.due_soon',
  'task.overdue_escalated',
  'task.acceptance_reminder',
  'task.acceptance_overdue',
];

/** Mã kết nối hết hạn sau (phút) */
export const ZALO_LINK_CODE_TTL_MINUTES = 15;

/** Kết quả gửi 1 tin Zalo cá nhân (lưu ở zaloDeliveries) */
export enum ZaloDeliveryStatus {
  /** Zalo nhận tin thành công */
  Sent = 'sent',
  /** Zalo trả lỗi (bị chặn, token sai, mạng…) */
  Failed = 'failed',
  /** Người nhận chưa kết nối Zalo → không gửi được */
  NotLinked = 'not_linked',
}

/** Loại tin không gắn với thông báo web: bản tin sáng */
export const ZALO_DIGEST_TYPE = 'zalo.digest';
