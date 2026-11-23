export interface ApiProject {
  _id: string;
  name: string;
  serviceType?: string;
  leaderIds: string[];
  memberIds: string[];
  archived: boolean;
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

export function createProject(input: {
  name: string;
  serviceType?: string;
  leaderIds: string[];
  memberIds?: string[];
}) {
  return request<ApiProject>('/projects', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateProject(
  projectId: string,
  input: { name?: string; serviceType?: string; leaderIds?: string[] },
) {
  return request<ApiProject>(`/projects/${projectId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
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
