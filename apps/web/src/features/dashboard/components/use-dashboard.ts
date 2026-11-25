'use client';

// Dữ liệu trang Tổng quan: tải 1 lần + tự làm mới mỗi 60 giây khi tab đang mở.
import { WorkspaceRole } from '@qcc/shared';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/features/auth/auth-provider';
import { DashboardOverview, getDashboardOverview } from '@/features/dashboard/api/dashboard-api';
import { getErrorMessage } from '@/lib/errors';

const REFRESH_MS = 60_000;

export function useDashboard() {
  const { member } = useAuth();
  const allowed = member?.role === WorkspaceRole.Admin;
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      setData(await getDashboardOverview());
      setError('');
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [allowed, load]);

  return { allowed, data, error, refreshing, reload: load };
}
