import type { WorkspaceRole } from '@qcc/shared';

export interface WorkloadItem {
  userId: string;
  role: WorkspaceRole | null;
  name: string;
  email: string;
  total: number;
  pending: number;
  overdue: number;
  dueToday: number;
  inProgress: number;
  done: number;
}

export async function listWorkload(): Promise<WorkloadItem[]> {
  const response = await fetch('/api/tasks/workload', { credentials: 'include' });
  if (!response.ok) throw new Error('FORBIDDEN');
  return response.json();
}
