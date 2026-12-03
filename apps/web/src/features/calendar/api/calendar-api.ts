import type { WorkspaceRole } from '@qcc/shared';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { apiPath } from '@/lib/api-path';

/** Task trên lịch tổng: kèm tên dự án + người phụ trách (backend gộp sẵn) */
export interface CalendarTask extends ApiTask {
  projectName: string;
  ownerName: string;
  ownerRole: WorkspaceRole | null;
}

/** GET /tasks/calendar: task có hạn hoặc giờ air trong khoảng [from, to] (tối đa ~2 tháng) */
export async function listCalendarTasks(from: Date, to: Date): Promise<CalendarTask[]> {
  const params = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
  const response = await fetch(apiPath(`/tasks/calendar?${params}`), { credentials: 'include' });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new Error(body?.code ?? body?.message ?? 'REQUEST_FAILED');
  }
  return response.json();
}
