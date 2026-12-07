import type { LeadStatus } from '@qcc/shared';
import { apiPath } from '@/lib/api-path';

export interface ApiLeadNote {
  _id: string;
  by: string;
  byName: string;
  kind: 'note' | 'status';
  body: string;
  at: string;
}

/** Khách hàng tiềm năng (brief từ landing page) */
export interface ApiLead {
  _id: string;
  status: LeadStatus;
  brand: string;
  market: string;
  industry: string;
  links: string;
  brandType: string;
  goals: string[];
  platforms: string[];
  package: string;
  qVideo?: number;
  qPost?: number;
  budget: string;
  timing: string;
  name: string;
  phone: string;
  email: string;
  channel: string;
  note: string;
  assigneeId?: string;
  assigneeName?: string | null;
  notes?: ApiLeadNote[];
  contactedAt?: string;
  closedAt?: string;
  utm?: { source: string; medium: string; campaign: string };
  pageUrl?: string;
  createdAt: string;
}

export interface LeadList {
  items: ApiLead[];
  total: number;
  page: number;
  limit: number;
  counts: Record<LeadStatus, number>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiPath(path), {
    credentials: 'include',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new Error(body?.code ?? body?.message ?? 'REQUEST_FAILED');
  }
  return response.json();
}

export function listLeads(params: { status?: LeadStatus; q?: string; page?: number }) {
  const search = new URLSearchParams();
  if (params.status) search.set('status', params.status);
  if (params.q?.trim()) search.set('q', params.q.trim());
  if (params.page) search.set('page', String(params.page));
  return request<LeadList>(`/leads${search.size ? `?${search}` : ''}`);
}

export const getLead = (id: string) => request<ApiLead>(`/leads/${encodeURIComponent(id)}`);

export const updateLead = (id: string, input: { status?: LeadStatus; assigneeId?: string | null }) =>
  request<ApiLead>(`/leads/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });

export const addLeadNote = (id: string, body: string) =>
  request<ApiLead>(`/leads/${encodeURIComponent(id)}/notes`, { method: 'POST', body: JSON.stringify({ body }) });
