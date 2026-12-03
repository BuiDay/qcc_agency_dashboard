'use client';

import { useEffect, useState } from 'react';
import { isWorkspaceStaffRole, WorkspaceRole } from '@qcc/shared';
import { ChartNoAxesColumn, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/features/auth/auth-provider';
import { listWorkload, WorkloadItem } from '@/features/workload/api/workload-api';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { RoleBadge } from '@/components/app/role';
import { UserAvatar } from '@/components/app/user-avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WorkloadKpi } from './workload-kpi';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

/** Phân đoạn của thanh tải: màu theo trạng thái */
const SEGMENTS: { key: keyof WorkloadItem; label: string; color: string }[] = [
  { key: 'overdue', label: 'Quá hạn', color: 'bg-danger' },
  { key: 'pending', label: 'Chờ nhận', color: 'bg-warning' },
  { key: 'inProgress', label: 'Đang làm', color: 'bg-status-in-progress' },
  { key: 'done', label: 'Hoàn thành', color: 'bg-status-done/60' },
];

export function WorkloadPage() {
  const { member } = useAuth();
  const allowed = member !== null && (member.role === WorkspaceRole.Admin || isWorkspaceStaffRole(member.role));
  const [items, setItems] = useState<WorkloadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    listWorkload()
      .then((rows) => setItems([...rows].sort((a, b) => b.overdue - a.overdue || b.inProgress + b.pending - (a.inProgress + a.pending))))
      .catch((loadError) => setError(getErrorMessage(loadError)))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    if (allowed) load();
  }, [allowed]);

  // Thanh dài nhất = người có nhiều task nhất
  const max = Math.max(1, ...items.map((item) => SEGMENTS.reduce((sum, seg) => sum + Number(item[seg.key]), 0)));

  return (
      <PageBody>
        <PageHeader eyebrow="Tải công việc" title="Workload" description="Ai đang nhiều việc, ai còn trống; KPI đúng hạn theo tháng để xét thưởng." />
        {!allowed ? (
          <EmptyState icon={ShieldAlert} title="Bạn không có quyền xem Workload" />
        ) : (
          <Tabs defaultValue="load" className="gap-4">
            <TabsList variant="line">
              <TabsTrigger value="load">Tải hiện tại</TabsTrigger>
              <TabsTrigger value="kpi">KPI đúng hạn</TabsTrigger>
            </TabsList>
            <TabsContent value="kpi"><WorkloadKpi /></TabsContent>
            <TabsContent value="load" className="space-y-4">
            {loading ? (
              <div className="space-y-2">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-14 w-full" />)}</div>
            ) : error ? (
              <EmptyState icon={ChartNoAxesColumn} title="Không tải được workload" description={error} action={<Button variant="outline" onClick={load}>Thử lại</Button>} />
            ) : !items.length ? (
              <EmptyState icon={ChartNoAxesColumn} title="Chưa có dữ liệu" description="Giao task cho thành viên để bắt đầu theo dõi tải công việc." />
            ) : (
              <>
                <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                  {SEGMENTS.map((seg) => (
                    <span key={seg.key} className="inline-flex items-center gap-1.5"><span className={cn('size-2.5 rounded-sm', seg.color)} />{seg.label}</span>
                  ))}
                </div>
                <div className="overflow-hidden rounded-2xl border bg-card shadow-card">
                  <div className="hidden grid-cols-[minmax(0,14rem)_minmax(0,1fr)_repeat(4,4.5rem)] gap-4 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
                    <span>Thành viên</span><span>Tải công việc</span>
                    <span className="text-right">Đang làm</span><span className="text-right">Chờ nhận</span>
                    <span className="text-right">Hôm nay</span><span className="text-right">Quá hạn</span>
                  </div>
                  <ul className="divide-y">
                    {items.map((item) => (
                      <li key={item.userId} className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_repeat(4,4.5rem)]">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar name={item.name} role={item.role} size="md" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 truncate text-sm font-medium">
                              {item.name}
                              {item.role ? <RoleBadge role={item.role} size="sm" /> : null}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">{item.email}</p>
                          </div>
                        </div>
                        <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" title={`${item.total} task`}>
                          {SEGMENTS.map((seg) => {
                            const value = Number(item[seg.key]);
                            return value ? <span key={seg.key} className={seg.color} style={{ width: `${(value / max) * 100}%` }} /> : null;
                          })}
                        </div>
                        <Metric label="Đang làm" value={item.inProgress} />
                        <Metric label="Chờ nhận" value={item.pending} />
                        <Metric label="Hôm nay" value={item.dueToday} tone={item.dueToday ? 'text-warning' : undefined} />
                        <Metric label="Quá hạn" value={item.overdue} tone={item.overdue ? 'text-danger font-semibold' : undefined} />
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
            </TabsContent>
          </Tabs>
        )}
      </PageBody>
  );
}

function Metric({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <span className={cn('flex justify-between text-sm tabular-nums md:block md:text-right', tone)}>
      <span className="text-xs text-muted-foreground md:hidden">{label}</span>
      {value}
    </span>
  );
}
