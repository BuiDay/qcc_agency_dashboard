// Nhãn tiếng Việt cho enum dùng chung. Chỉ khai báo ở đây, các trang import lại.
import { WorkspaceRole } from '@qcc/shared';

/** Nhãn trạng thái: khai báo ở packages/shared (dùng chung với API) */
export { TASK_STATUS_LABELS } from '@qcc/shared';

export const WORKSPACE_ROLE_LABELS: Record<WorkspaceRole, string> = {
  [WorkspaceRole.Admin]: 'Admin',
  [WorkspaceRole.Leader]: 'Leader',
  [WorkspaceRole.Designer]: 'Designer',
  [WorkspaceRole.Editor]: 'Editor',
  [WorkspaceRole.ContentWriter]: 'Content Writer',
  [WorkspaceRole.Client]: 'Khách hàng',
};
