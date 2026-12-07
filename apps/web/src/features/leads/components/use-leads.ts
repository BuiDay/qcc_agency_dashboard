'use client';

// Dữ liệu trang Khách hàng tiềm năng: danh sách theo trạng thái + tìm kiếm, mở chi tiết, đổi trạng thái, ghi chú.
import { LeadStatus, WorkspaceRole } from '@qcc/shared';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/auth-provider';
import { addLeadNote, ApiLead, getLead, LeadList, listLeads, updateLead } from '@/features/leads/api/leads-api';
import { listMembers, WorkspaceMember } from '@/features/members/api/members-api';
import { getErrorMessage } from '@/lib/errors';

export type LeadFilter = LeadStatus | 'all';

export function useLeads() {
  const { member } = useAuth();
  const allowed = member?.role === WorkspaceRole.Admin;
  const [filter, setFilter] = useState<LeadFilter>('all');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<LeadList | null>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ApiLead | null>(null);
  const [saving, setSaving] = useState(false);
  const [staff, setStaff] = useState<WorkspaceMember[]>([]);

  const load = useCallback(async () => {
    if (!allowed) return;
    setError('');
    try {
      setData(await listLeads({ status: filter === 'all' ? undefined : filter, q: query }));
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    }
  }, [allowed, filter, query]);

  // Tìm kiếm: chờ người dùng gõ xong 300ms
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 300);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (allowed) listMembers().then((rows) => setStaff(rows.filter((row) => row.active && row.role !== WorkspaceRole.Client))).catch(() => undefined);
  }, [allowed]);

  useEffect(() => {
    if (!openId) return setDetail(null);
    setDetail(null);
    getLead(openId).then(setDetail).catch((loadError) => toast.error(getErrorMessage(loadError)));
  }, [openId]);

  async function mutate(action: () => Promise<ApiLead>, success: string) {
    setSaving(true);
    try {
      const updated = await action();
      setDetail(updated);
      toast.success(success);
      void load();
      return true;
    } catch (actionError) {
      toast.error(getErrorMessage(actionError));
      return false;
    } finally {
      setSaving(false);
    }
  }

  return {
    allowed, filter, setFilter, query, setQuery, data, error, reload: load,
    openId, setOpenId, detail, saving, staff,
    changeStatus: (status: LeadStatus) => (openId ? mutate(() => updateLead(openId, { status }), 'Đã cập nhật trạng thái') : Promise.resolve(false)),
    assign: (assigneeId: string | null) => (openId ? mutate(() => updateLead(openId, { assigneeId }), 'Đã cập nhật người phụ trách') : Promise.resolve(false)),
    addNote: (body: string) => (openId ? mutate(() => addLeadNote(openId, body), 'Đã thêm ghi chú') : Promise.resolve(false)),
  };
}

export type LeadsState = ReturnType<typeof useLeads>;
