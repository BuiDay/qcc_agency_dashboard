import {
  CycleDelayStatus,
  ProjectCycleStatus,
  ProjectSupervisorAssignment,
  TaskStatusType,
  WorkspaceRole,
} from '@qcc/shared';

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
}

interface ApiErrorBody {
  code?: string;
  message?: string;
  details?: string[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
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
  input: { name: string; startDate: string; acceptanceDueDate: string },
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
