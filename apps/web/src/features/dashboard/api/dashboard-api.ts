import type { ContentType, DueDateChangeStatus, LeadStatus, TaskStatusType, WorkspaceRole } from '@qcc/shared';
import { apiPath } from '@/lib/api-path';

export interface DashboardPerson {
  userId: string;
  name: string;
  role: WorkspaceRole | null;
}

export interface DashboardTaskRef {
  taskId: string;
  projectId: string;
  projectName: string;
  title: string;
  owner: DashboardPerson;
  dueDate: string | null;
}

/** Số liệu trang Tổng quan (Admin) – GET /dashboard/overview */
export interface DashboardOverview {
  generatedAt: string;
  month: string;
  counts: {
    activeProjects: number;
    projectsWithoutCycle: number;
    openTasks: number;
    overdue: number;
    dueToday: number;
    dueNext7Days: number;
    pendingAcceptance: number;
    declined: number;
    internalReview: number;
    clientReview: number;
    revision: number;
    doneThisMonth: number;
    onTimeRate: number | null;
    lateThisMonth: number;
  };
  statusBreakdown: { statusType: TaskStatusType; count: number }[];
  attention: {
    rescheduleRequests: (DashboardTaskRef & { newDueDate: string; reason: string; status: DueDateChangeStatus; needsMe: boolean })[];
    cycleDelays: {
      projectId: string;
      projectName: string;
      cycleId: string;
      cycleName: string;
      reason: string;
      requestedBy: DashboardPerson;
      requestedAt: string;
      acceptanceDueDate: string;
    }[];
    declinedTasks: (DashboardTaskRef & { reason: string })[];
  };
  projects: {
    projectId: string;
    name: string;
    serviceType: string;
    leaders: DashboardPerson[];
    cycle: { cycleId: string; name: string; acceptanceDueDate: string; daysLeft: number } | null;
    total: number;
    done: number;
    overdue: number;
    clientReview: number;
    progress: number;
    /** KPI đợt: đã air / mục tiêu theo loại nội dung */
    kpi: { contentType: ContentType; target: number; planned: number; aired: number }[];
  }[];
  clientWaits: (DashboardTaskRef & { waitingDays: number })[];
  people: (DashboardPerson & { open: number; overdue: number; pending: number })[];
  /** Khách hàng tiềm năng từ landing page (có thể thiếu nếu API cũ) */
  leads?: {
    newCount: number;
    thisMonth: number;
    recent: { leadId: string; brand: string; industry: string; name: string; phone: string; budget: string; package: string; status: LeadStatus; createdAt: string }[];
  };
}

export async function getDashboardOverview(): Promise<DashboardOverview> {
  const response = await fetch(apiPath('/dashboard/overview'), { credentials: 'include' });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new Error(body?.code ?? body?.message ?? 'REQUEST_FAILED');
  }
  return response.json();
}
