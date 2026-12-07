import type { WorkspaceRole, ZaloDeliveryStatus } from '@qcc/shared';
import { apiPath } from '@/lib/api-path';

export interface ZaloMyStatus {
  enabled: boolean;
  botUrl: string;
  linked: boolean;
  displayName: string;
  linkedAt: string | null;
}

export interface ZaloLinkCode {
  code: string;
  expiresAt: string;
  botUrl: string;
  enabled: boolean;
}

export interface ZaloProjectStatus {
  enabled: boolean;
  linked: boolean;
  displayName: string;
}

export interface ZaloAdminStatus {
  enabled: boolean;
  ok: boolean;
  bot: { id?: string; account_name?: string; display_name?: string } | null;
  error: string;
  linkedUsers: number;
  linkedGroups: number;
  /** Nhân sự chưa kết nối Zalo cá nhân */
  unlinkedMembers: { userId: string; name: string; role: WorkspaceRole }[];
}

/** Tin Zalo gần nhất của 1 task gửi cho 1 người */
export interface ZaloTaskDelivery {
  userId: string;
  name: string;
  type: string;
  status: ZaloDeliveryStatus;
  error: string;
  sentAt: string | null;
  openedAt: string | null;
  /** Tổng số tin Zalo đã gửi người này về task */
  total: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiPath(path), { credentials: 'include', ...init });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new Error(body?.code ?? body?.message ?? 'REQUEST_FAILED');
  }
  return response.json();
}

export const getMyZalo = () => request<ZaloMyStatus>('/zalo/me');
export const createMyZaloCode = () => request<ZaloLinkCode>('/zalo/me/link-code', { method: 'POST' });
export const unlinkMyZalo = () => request<{ success: boolean }>('/zalo/me', { method: 'DELETE' });

export const getProjectZalo = (projectId: string) => request<ZaloProjectStatus>(`/zalo/projects/${encodeURIComponent(projectId)}`);
export const createProjectZaloCode = (projectId: string) =>
  request<ZaloLinkCode>(`/zalo/projects/${encodeURIComponent(projectId)}/link-code`, { method: 'POST' });
export const unlinkProjectZalo = (projectId: string) =>
  request<{ success: boolean }>(`/zalo/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' });

export const getZaloAdminStatus = () => request<ZaloAdminStatus>('/zalo/admin/status');
export const setupZaloWebhook = () => request<{ ok: boolean; url?: string; error: string }>('/zalo/admin/webhook', { method: 'POST' });

export const getTaskZaloDeliveries = (taskId: string) =>
  request<ZaloTaskDelivery[]>(`/zalo/tasks/${encodeURIComponent(taskId)}/deliveries`);
export const markZaloOpened = (deliveryId: string) =>
  request<{ success: boolean }>(`/zalo/deliveries/${encodeURIComponent(deliveryId)}/opened`, { method: 'POST' });
