import type { InboxItemKind } from '@qcc/shared';
import { apiPath } from '@/lib/api-path';

/** 1 việc chờ người dùng xử lý – GET /dashboard/inbox */
export interface InboxItem {
  kind: InboxItemKind;
  projectId: string;
  projectName: string;
  taskId?: string;
  cycleId?: string;
  title: string;
  fromUserId?: string;
  fromName?: string;
  note?: string;
  dueDate?: string;
  newDueDate?: string;
  at: string;
}

export async function listInbox(): Promise<InboxItem[]> {
  const response = await fetch(apiPath('/dashboard/inbox'), { credentials: 'include' });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new Error(body?.code ?? body?.message ?? 'REQUEST_FAILED');
  }
  return response.json();
}

/** Mở đúng chỗ xử lý: task → khung chi tiết task; đợt → trang dự án ở đúng đợt */
export const inboxHref = (item: InboxItem) =>
  item.taskId
    ? `/projects/${item.projectId}?task=${item.taskId}`
    : `/projects/${item.projectId}${item.cycleId ? `?cycle=${item.cycleId}` : ''}`;
