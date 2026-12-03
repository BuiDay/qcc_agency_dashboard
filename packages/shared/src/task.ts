/**
 * Trạng thái cố định của task (cột Kanban). Thứ tự quy trình:
 * Tiếp nhận công việc → Đang thực hiện → Duyệt nội bộ → Khách duyệt ⇄ Chỉnh sửa → Hoàn thành
 * Feedback nhiều vòng không thêm trạng thái: vòng lặp review ⇄ revision, đếm bằng revisionCount/reviewHistory.
 */
export enum TaskStatusType {
  Todo = 'todo',
  InProgress = 'in_progress',
  InternalReview = 'internal_review',
  ClientReview = 'client_review',
  Revision = 'revision',
  Done = 'done',
}

/** Nhãn tiếng Việt của trạng thái (dùng chung web + nội dung thông báo ở API) */
export const TASK_STATUS_LABELS: Record<TaskStatusType, string> = {
  [TaskStatusType.Todo]: 'Tiếp nhận công việc',
  [TaskStatusType.InProgress]: 'Đang thực hiện',
  [TaskStatusType.InternalReview]: 'Duyệt nội bộ',
  [TaskStatusType.ClientReview]: 'Khách duyệt',
  [TaskStatusType.Revision]: 'Chỉnh sửa',
  [TaskStatusType.Done]: 'Hoàn thành',
};

/** Thứ tự cột hiển thị trên bảng */
export const TASK_STATUS_ORDER: readonly TaskStatusType[] = [
  TaskStatusType.Todo,
  TaskStatusType.InProgress,
  TaskStatusType.InternalReview,
  TaskStatusType.ClientReview,
  TaskStatusType.Revision,
  TaskStatusType.Done,
];

/** Cột nhân viên không được kéo task vào (chỉ Admin/Leader dự án) */
export const STAFF_LOCKED_STATUSES: readonly TaskStatusType[] = [
  TaskStatusType.ClientReview,
  TaskStatusType.Done,
];

/** Trạng thái được phép nộp duyệt */
/** Task đã vào các trạng thái này = đã bàn giao (lần nộp duyệt đầu); dùng tính đúng/trễ hạn KPI */
export const DELIVERED_STATUSES: TaskStatusType[] = [
  TaskStatusType.InternalReview,
  TaskStatusType.ClientReview,
  TaskStatusType.Done,
];

export const SUBMITTABLE_STATUSES: readonly TaskStatusType[] = [
  TaskStatusType.InProgress,
  TaskStatusType.Revision,
];

/** Nguồn của 1 lần đổi deadline (lưu trong lịch sử) */
export enum DueDateChangeSource {
  /** Sửa task trong form (Leader/Admin) */
  Edit = 'edit',
  /** Bấm "Dời deadline" */
  Reschedule = 'reschedule',
  /** Người thực hiện nhận việc kèm dời deadline */
  AcceptWithNewDate = 'accept_with_new_date',
}

/** Trạng thái 1 lần đổi deadline: người thực hiện xin → chờ Leader/Admin duyệt; Leader/Admin đổi → duyệt luôn */
export enum DueDateChangeStatus {
  Pending = 'pending',
  /** Leader đã duyệt nhưng task đã quá hạn → chờ người giám sát xác nhận (deadline chưa đổi, vẫn tính trễ) */
  LeaderApproved = 'leader_approved',
  /** Đã duyệt: deadline đổi, không tính trễ theo hạn cũ */
  Approved = 'approved',
  /** Từ chối: giữ hạn cũ, nộp sau hạn vẫn tính trễ */
  Rejected = 'rejected',
}

/** Yêu cầu dời deadline còn đang xử lý (chưa có kết quả cuối) */
export const OPEN_DUE_DATE_STATUSES: DueDateChangeStatus[] = [DueDateChangeStatus.Pending, DueDateChangeStatus.LeaderApproved];

/** Loại nội dung của task lịch lên bài – dùng đếm KPI đợt (số post, số video đã air) */
export enum ContentType {
  Post = 'post',
  Video = 'video',
}

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  [ContentType.Post]: 'Post',
  [ContentType.Video]: 'Video',
};

/** Loại việc chờ người dùng xử lý (mục "Cần bạn xử lý" ở Việc của tôi) */
export enum InboxItemKind {
  /** Bài chờ duyệt nội bộ (người duyệt / Leader) */
  Review = 'review',
  /** Xin dời deadline chờ duyệt (Leader / người giám sát) */
  Reschedule = 'reschedule',
  /** Leader đã duyệt dời hạn task quá hạn – chờ người giám sát xác nhận */
  RescheduleSupervisor = 'reschedule_supervisor',
  /** Task bị báo bận – cần dời hạn hoặc giao lại */
  Declined = 'declined',
  /** Đợt đã nghiệm thu chờ người giám sát chốt KPI */
  KpiConfirm = 'kpi_confirm',
  /** Leader xin gia hạn đợt – chờ Admin duyệt */
  CycleDelay = 'cycle_delay',
}

export enum TaskType {
  Normal = 'normal',
  Publication = 'publication',
}

export enum AcceptanceStatus {
  Pending = 'pending',
  Accepted = 'accepted',
  Declined = 'declined',
}

export enum TaskReviewResult {
  Approved = 'approved',
  RevisionRequired = 'revision_required',
}

export enum TaskApprovalStatus {
  Pending = 'pending',
  Approved = 'approved',
  RevisionRequired = 'revision_required',
}
