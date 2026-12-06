import type { TaskStatusType } from '@qcc/shared';
import { apiPath } from '@/lib/api-path';

export interface ApiNotification {
  _id: string;
  type: string;
  title: string;
  body: string;
  taskId?: string;
  projectId?: string;
  /** Ngữ cảnh để người đọc hiểu thông báo thuộc dự án / task / đợt nào, do ai làm */
  projectName?: string;
  taskTitle?: string;
  taskStatusType?: TaskStatusType;
  projectCycleId?: string;
  cycleName?: string;
  actorId?: string;
  actorName?: string;
  /** Brief mới từ landing page → mở trang Khách hàng tiềm năng */
  leadId?: string;
  readAt?: string;
  createdAt: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiPath(`/notifications${path}`), {
    credentials: 'include',
    ...init,
  });
  if (!response.ok) throw new Error('REQUEST_FAILED');
  return response.json();
}

export function listNotifications() {
  return request<ApiNotification[]>('');
}

export function markNotificationRead(id: string) {
  return request<ApiNotification>(`/${id}/read`, { method: 'POST' });
}

export function markAllNotificationsRead() {
  return request<{ modifiedCount: number }>('/read-all', { method: 'POST' });
}
