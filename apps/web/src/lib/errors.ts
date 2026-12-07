// Dịch mã lỗi backend (ERROR_CODE) sang câu tiếng Việt cho người dùng.
const MESSAGES: Record<string, string> = {
  UNAUTHORIZED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOT_FOUND: 'Dữ liệu không còn khả dụng.',
  CONFLICT: 'Dữ liệu đã thay đổi. Vui lòng tải lại và thử lần nữa.',
  VALIDATION_FAILED: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.',
  REQUEST_FAILED: 'Không thể kết nối tới máy chủ. Vui lòng thử lại.',
  INVALID_TASK_TRANSITION: 'Task chưa thể chuyển ở bước hiện tại.',
  TASK_RESCHEDULE_PENDING: 'Task đang có yêu cầu dời deadline chờ duyệt. Xử lý yêu cầu đó trước.',
  TASK_RESCHEDULE_NEEDS_SUPERVISOR: 'Task đã quá hạn: đổi deadline cần người giám sát dự án xác nhận. Dùng nút Dời deadline trong task.',
  TASK_CONTENT_TYPE_REQUIRED: 'Lịch lên bài cần chọn loại nội dung (Post hoặc Video).',
  TASK_NOT_AIRABLE: 'Chỉ xác nhận đã air cho lịch lên bài đã hoàn thành (khách đã duyệt).',
  REVIEW_NOTE_REQUIRED: 'Trả về chỉnh sửa cần ghi góp ý để người làm biết cần sửa gì.',
  RESCHEDULE_SELF_REVIEW: 'Không thể tự duyệt yêu cầu dời deadline trên task của chính mình – cần người khác duyệt.',
  OWN_TASK_DUE_DATE_LOCKED: 'Task của chính bạn: không tự sửa deadline, hãy dùng “Xin dời deadline” để người khác duyệt.',
  TASK_COLUMN_LOCKED: 'Bạn chưa thể chuyển task tới cột này.',
  PROJECT_CYCLE_ACTIVE_EXISTS: 'Dự án đang có một đợt chưa nghiệm thu.',
  PROJECT_CYCLE_REQUIRED: 'Tạo hoặc mở đợt đang thực hiện trước khi tạo task.',
  PROJECT_CYCLE_DATE_OUT_OF_RANGE: 'Hạn hoàn thành và ngày air phải nằm trong thời gian của đợt.',
  PROJECT_CYCLE_TASKS_INCOMPLETE: 'Cần hoàn thành toàn bộ task trước khi nghiệm thu.',
  PROJECT_CYCLE_NO_TASKS_TO_DELAY: 'Không có task chưa hoàn thành để xin gia hạn.',
  PROJECT_CYCLE_DELAY_NOT_DUE: 'Chỉ gửi yêu cầu gia hạn từ ngày đến hạn nghiệm thu.',
  PROJECT_CYCLE_DELAY_PENDING: 'Yêu cầu gia hạn đang chờ xử lý.',
  PROJECT_CYCLE_DELAY_NOT_APPROVED: 'Chỉ chọn hạn mới sau khi Admin duyệt.',
  STORAGE_NOT_CONFIGURED: 'Chưa cấu hình nơi lưu tệp (S3). Báo Admin kiểm tra.',
  FILE_TOO_LARGE: 'Tệp quá lớn (tối đa 20 MB). Video/tệp nặng hãy gửi link Google Drive.',
  FILE_TYPE_NOT_ALLOWED: 'Loại tệp này không được tải lên. Chỉ nhận ảnh, PDF, Word, Excel, PowerPoint, ZIP.',
  UPLOAD_INCOMPLETE: 'Tải tệp chưa xong, vui lòng thử lại.',
};

export function getErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : '';
  return MESSAGES[code] || code || 'Đã xảy ra lỗi. Vui lòng thử lại.';
}
