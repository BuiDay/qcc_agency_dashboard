// Nhãn tiếng Việt cho enum dùng chung. Chỉ khai báo ở đây, các trang import lại.
import { TaskStatusType, WorkspaceRole } from '@qcc/shared';

export const TASK_STATUS_LABELS: Record<TaskStatusType, string> = {
  [TaskStatusType.Todo]: 'Tiếp nhận công việc',
  [TaskStatusType.InProgress]: 'Đang thực hiện',
  [TaskStatusType.InternalReview]: 'Duyệt nội bộ',
  [TaskStatusType.ClientReview]: 'Khách duyệt',
  [TaskStatusType.Revision]: 'Chỉnh sửa',
  [TaskStatusType.Done]: 'Hoàn thành',
};

export const WORKSPACE_ROLE_LABELS: Record<WorkspaceRole, string> = {
  [WorkspaceRole.Admin]: 'Admin',
  [WorkspaceRole.Leader]: 'Leader',
  [WorkspaceRole.Designer]: 'Designer',
  [WorkspaceRole.Editor]: 'Editor',
  [WorkspaceRole.ContentWriter]: 'Content Writer',
  [WorkspaceRole.Client]: 'Khách hàng',
};
