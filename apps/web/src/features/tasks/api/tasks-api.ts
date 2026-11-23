import { AcceptanceStatus, TaskStatusType } from '@qcc/shared';

export interface ApiTask {
  _id: string;
  title: string;
  description: string;
  projectId: string;
  ownerId: string;
  statusType: TaskStatusType;
  dueDate?: string;
  acceptance: { status: AcceptanceStatus; reason?: string };
  checklist?: { text: string; done: boolean }[];
  statusChangedAt: string;
  submissionNote?: string;
  revisionCount: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { code?: string } | null;
    throw new Error(body?.code ?? 'REQUEST_FAILED');
  }
  return response.json();
}

export function listMyTasks(userId: string) {
  return request<ApiTask[]>(`/tasks?ownerId=${encodeURIComponent(userId)}`);
}

export function acceptTask(taskId: string) {
  return request<ApiTask>(`/tasks/${taskId}/accept`, { method: 'POST' });
}

export function declineTask(taskId: string, reason: string) {
  return request<ApiTask>(`/tasks/${taskId}/decline`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function submitTask(taskId: string, note = '') {
  return request<ApiTask>(`/tasks/${taskId}/submit`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}
