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
