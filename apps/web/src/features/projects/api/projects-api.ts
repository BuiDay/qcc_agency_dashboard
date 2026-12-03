import {
  ContentType,
  CycleDelayStatus,
  CycleKpiStatus,
  ProjectCycleStatus,
  ProjectRole,
  ProjectSupervisorAssignment,
  TaskStatusType,
  WorkspaceRole,
} from '@qcc/shared';
import type { ApiAttachment } from '@/features/tasks/api/tasks-api';
import { apiPath } from '@/lib/api-path';

export interface ApiProject extends ProjectSupervisorAssignment {
  _id: string;
  name: string;
  serviceType?: string;
  leaderIds: string[];
  memberIds: string[];
  archived: boolean;
}

export interface ApiProjectTeamMember {
  userId: string;
  name: string;
  avatar?: string;
  role: WorkspaceRole;
  /** Vai trò trong dự án: leader / member / supervisor (người giám sát) */
  projectRole?: ProjectRole;
  active: boolean;
}

export interface ApiCycleDelayRequest {
  _id: string;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  status: CycleDelayStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote: string;
  previousAcceptanceDueDate: string;
  newAcceptanceDueDate?: string;
  dateSetBy?: string;
  dateSetAt?: string;
}

export interface ApiProjectCycle {
  _id: string;
  projectId: string;
  name: string;
  sequence: number;
  startDate: string;
  acceptanceDueDate: string;
  status: ProjectCycleStatus;
  delayRequests: ApiCycleDelayRequest[];
  acceptedAt?: string;
  acceptedBy?: string;
  acceptanceNote: string;
  reportSnapshot?: {
    taskCount: number;
    completedCount: number;
    overdueCount: number;
    statusCounts: { statusType: TaskStatusType; count: number }[];
    assigneeCounts: {
      userId: string;
      taskCount: number;
      completedCount: number;
    }[];
  };
  /** Mục tiêu KPI: số post / video cần air */
  kpiTargets?: ApiCycleKpiTarget[];
  /** Tiến độ KPI (chỉ đợt đang chạy, tính trực tiếp) */
  kpiProgress?: ApiCycleKpiItem[];
  /** KPI chốt khi nghiệm thu */
  kpiResult?: {
    items: ApiCycleKpiItem[];
    achieved: boolean;
    recordedAt: string;
    status: CycleKpiStatus;
    confirmedBy?: string;
    confirmedAt?: string;
    confirmNote: string;
  };
}

export interface ApiCycleKpiTarget {
  contentType: ContentType;
  target: number;
}

export interface ApiCycleKpiItem extends ApiCycleKpiTarget {
  /** Số task lịch lên bài loại này trong đợt */
  planned: number;
  /** Số đã xác nhận air */
  aired: number;
}

interface ApiErrorBody {
  code?: string;
  message?: string;
  details?: string[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiPath(path), {
    credentials: 'include',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as ApiErrorBody | null;
    const detail = body?.details?.[0];
    throw new Error(
      detail ??
      body?.code ??
      body?.message ??
      'Không thể thực hiện thao tác dự án.',
    );
  }
  return response.json();
}

export function listProjects(includeArchived = false): Promise<ApiProject[]> {
  return request<ApiProject[]>(
    `/projects${includeArchived ? '?includeArchived=true' : ''}`,
  );
}

export function getProject(projectId: string): Promise<ApiProject> {
  return request<ApiProject>(`/projects/${encodeURIComponent(projectId)}`);
}

export function getProjectTeam(projectId: string): Promise<ApiProjectTeamMember[]> {
  return request<ApiProjectTeamMember[]>(
    `/projects/${encodeURIComponent(projectId)}/team`,
  );
}

export function getProjectCycles(projectId: string): Promise<ApiProjectCycle[]> {
  return request<ApiProjectCycle[]>(
    `/projects/${encodeURIComponent(projectId)}/cycles`,
  );
}

export function createProjectCycle(
  projectId: string,
  input: { name: string; startDate: string; acceptanceDueDate: string; kpiTargets?: ApiCycleKpiTarget[] },
): Promise<ApiProjectCycle> {
  return request<ApiProjectCycle>(
    `/projects/${encodeURIComponent(projectId)}/cycles`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function requestCycleDelay(
  projectId: string,
  cycleId: string,
  reason: string,
): Promise<ApiProjectCycle> {
  return request<ApiProjectCycle>(
    `/projects/${encodeURIComponent(projectId)}/cycles/${encodeURIComponent(cycleId)}/delay-requests`,
    { method: 'POST', body: JSON.stringify({ reason }) },
  );
}

export function reviewCycleDelay(
  projectId: string,
  cycleId: string,
  requestId: string,
  approved: boolean,
  note = '',
): Promise<ApiProjectCycle> {
  return request<ApiProjectCycle>(
    `/projects/${encodeURIComponent(projectId)}/cycles/${encodeURIComponent(cycleId)}/delay-requests/${encodeURIComponent(requestId)}/${approved ? 'approve' : 'reject'}`,
    { method: 'POST', body: JSON.stringify({ note }) },
  );
}

export function setCycleAcceptanceDate(
  projectId: string,
  cycleId: string,
  requestId: string,
  acceptanceDueDate: string,
): Promise<ApiProjectCycle> {
  return request<ApiProjectCycle>(
    `/projects/${encodeURIComponent(projectId)}/cycles/${encodeURIComponent(cycleId)}/delay-requests/${encodeURIComponent(requestId)}/date`,
    { method: 'POST', body: JSON.stringify({ acceptanceDueDate }) },
  );
}

export function updateCycleKpiTargets(projectId: string, cycleId: string, kpiTargets: ApiCycleKpiTarget[]): Promise<ApiProjectCycle> {
  return request<ApiProjectCycle>(
    `/projects/${encodeURIComponent(projectId)}/cycles/${encodeURIComponent(cycleId)}/kpi-targets`,
    { method: 'PUT', body: JSON.stringify({ kpiTargets }) },
  );
}

/** Người giám sát chốt KPI đợt đã nghiệm thu */
export function confirmCycleKpi(projectId: string, cycleId: string, note = ''): Promise<ApiProjectCycle> {
  return request<ApiProjectCycle>(
    `/projects/${encodeURIComponent(projectId)}/cycles/${encodeURIComponent(cycleId)}/kpi-confirm`,
    { method: 'POST', body: JSON.stringify({ note }) },
  );
}

/** Link tài liệu của dự án (không thuộc task) */
export function listProjectAttachments(projectId: string) {
  return request<ApiAttachment[]>(`/projects/${encodeURIComponent(projectId)}/attachments`);
}

export function addProjectAttachment(projectId: string, input: { url: string; name?: string }) {
  return request<ApiAttachment>(`/projects/${encodeURIComponent(projectId)}/attachments`, { method: 'POST', body: JSON.stringify(input) });
}

export function removeProjectAttachment(projectId: string, attachmentId: string) {
  return request<{ success: boolean }>(
    `/projects/${encodeURIComponent(projectId)}/attachments/${encodeURIComponent(attachmentId)}`,
    { method: 'DELETE' },
  );
}

export function acceptProjectCycle(
  projectId: string,
  cycleId: string,
  note = '',
): Promise<ApiProjectCycle> {
  return request<ApiProjectCycle>(
    `/projects/${encodeURIComponent(projectId)}/cycles/${encodeURIComponent(cycleId)}/accept`,
    { method: 'POST', body: JSON.stringify({ note }) },
  );
}

export function createProject(input: {
  name: string;
  serviceType?: string;
  leaderIds: string[];
  memberIds?: string[];
} & ProjectSupervisorAssignment) {
  return request<ApiProject>('/projects', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateProject(
  projectId: string,
  input: {
    name?: string;
    serviceType?: string;
    leaderIds?: string[];
  } & ProjectSupervisorAssignment,
) {
  return request<ApiProject>(`/projects/${projectId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

/** Nhân sự còn có thể thêm vào dự án (Admin, Leader dự án) */
export async function listAvailableMembers(projectId: string): Promise<{ userId: string; name: string; email: string; role: WorkspaceRole }[]> {
  const rows = await request<{ role: WorkspaceRole; userId: { _id: string; name: string; email: string } | null }[]>(
    `/projects/${encodeURIComponent(projectId)}/members`,
  );
  return rows
    .filter((row) => row.userId)
    .map((row) => ({ userId: row.userId!._id, name: row.userId!.name, email: row.userId!.email, role: row.role }));
}

export function addProjectMembers(projectId: string, memberIds: string[]) {
  return request<ApiProject>(`/projects/${projectId}/members`, {
    method: 'POST',
    body: JSON.stringify({ memberIds }),
  });
}

export function archiveProject(projectId: string) {
  return request<ApiProject>(`/projects/${projectId}/archive`, {
    method: 'POST',
  });
}

export function restoreProject(projectId: string) {
  return request<ApiProject>(`/projects/${projectId}/restore`, {
    method: 'POST',
  });
}
