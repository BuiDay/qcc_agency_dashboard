export enum ErrorCode {
  Unauthorized = 'UNAUTHORIZED',
  Forbidden = 'FORBIDDEN',
  NotFound = 'NOT_FOUND',
  Conflict = 'CONFLICT',
  ValidationFailed = 'VALIDATION_FAILED',
  TaskColumnLocked = 'TASK_COLUMN_LOCKED',
  InvalidTaskTransition = 'INVALID_TASK_TRANSITION',
  TaskReschedulePending = 'TASK_RESCHEDULE_PENDING',
  TaskRescheduleNeedsSupervisor = 'TASK_RESCHEDULE_NEEDS_SUPERVISOR',
  /** Không duyệt yêu cầu dời hạn của chính mình / trên task của chính mình */
  RescheduleSelfReview = 'RESCHEDULE_SELF_REVIEW',
  /** Task của chính mình đã nhận: không tự sửa deadline, phải xin dời */
  OwnTaskDueDateLocked = 'OWN_TASK_DUE_DATE_LOCKED',
  TaskContentTypeRequired = 'TASK_CONTENT_TYPE_REQUIRED',
  TaskNotAirable = 'TASK_NOT_AIRABLE',
  ReviewNoteRequired = 'REVIEW_NOTE_REQUIRED',
  ProjectCycleActiveExists = 'PROJECT_CYCLE_ACTIVE_EXISTS',
  ProjectCycleRequired = 'PROJECT_CYCLE_REQUIRED',
  ProjectCycleDateOutOfRange = 'PROJECT_CYCLE_DATE_OUT_OF_RANGE',
  ProjectCycleTasksIncomplete = 'PROJECT_CYCLE_TASKS_INCOMPLETE',
  ProjectCycleNoTasksToDelay = 'PROJECT_CYCLE_NO_TASKS_TO_DELAY',
  ProjectCycleDelayNotDue = 'PROJECT_CYCLE_DELAY_NOT_DUE',
  ProjectCycleDelayPending = 'PROJECT_CYCLE_DELAY_PENDING',
  ProjectCycleDelayNotApproved = 'PROJECT_CYCLE_DELAY_NOT_APPROVED',
  /** Chưa cấu hình lưu trữ S3 (S3_BUCKET…) */
  StorageNotConfigured = 'STORAGE_NOT_CONFIGURED',
  /** Tệp vượt dung lượng cho phép */
  FileTooLarge = 'FILE_TOO_LARGE',
  /** Loại tệp không được phép */
  FileTypeNotAllowed = 'FILE_TYPE_NOT_ALLOWED',
  /** Tệp chưa tải lên xong / không thấy trên kho */
  UploadIncomplete = 'UPLOAD_INCOMPLETE',
}
