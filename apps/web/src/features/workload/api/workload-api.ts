import type { WorkspaceRole } from '@qcc/shared';
import { apiPath } from '@/lib/api-path';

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
  const response = await fetch(apiPath('/tasks/workload'), { credentials: 'include' });
  if (!response.ok) throw new Error('FORBIDDEN');
  return response.json();
}

/** KPI đúng hạn theo người trong 1 tháng (task có deadline trong tháng) */
export interface KpiRow {
  userId: string;
  name: string;
  role: WorkspaceRole | null;
  assigned: number;
  /** Nộp duyệt lần đầu đúng hoặc trước deadline */
  onTime: number;
  /** Nộp sau deadline – tính trễ */
  late: number;
  /** Chưa nộp, đã quá deadline – tính trễ */
  lateOpen: number;
  notDue: number;
  /** Xin dời được duyệt (lý do chính đáng, không tính trễ) */
  excused: number;
  rejected: number;
  declined: number;
  onTimeRate: number | null;
  lateTasks: { taskId: string; projectId: string; title: string; dueDate: string; deliveredAt?: string }[];
}

export async function listWorkloadKpi(month: string): Promise<{ month: string; rows: KpiRow[] }> {
  const response = await fetch(apiPath(`/tasks/workload/kpi?month=${encodeURIComponent(month)}`), { credentials: 'include' });
  if (!response.ok) throw new Error('FORBIDDEN');
  return response.json();
}
