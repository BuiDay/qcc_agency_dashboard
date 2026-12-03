'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlarmClockOff, BadgeCheck, CalendarCheck2, ChevronDown, Hand, Target } from 'lucide-react';
import { KpiRow, listWorkloadKpi } from '@/features/workload/api/workload-api';
import { EmptyState } from '@/components/app/empty-state';
import { RoleBadge } from '@/components/app/role';
import { StatTile } from '@/components/app/stat-tile';
import { UserAvatar } from '@/components/app/user-avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

const thisMonth = () => new Date().toISOString().slice(0, 7);

/** Màu tỷ lệ đúng hạn: ≥90% xanh, ≥70% vàng, còn lại đỏ */
function rateTone(rate: number | null) {
  if (rate === null) return { text: 'text-muted-foreground', bar: 'bg-muted' };
  if (rate >= 90) return { text: 'text-emerald-600', bar: 'bg-emerald-500' };
  if (rate >= 70) return { text: 'text-amber-600', bar: 'bg-amber-500' };
  return { text: 'text-danger', bar: 'bg-danger' };
}

const COLUMNS = 'md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_repeat(6,4.75rem)]';

/** KPI đúng hạn theo tháng: dùng để xét thưởng. Dời hạn có lý do được duyệt không tính trễ; báo bận đếm riêng. */
export function WorkloadKpi() {
  const [month, setMonth] = useState(thisMonth);
  const [rows, setRows] = useState<KpiRow[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (!month) return;
    setRows(null);
    setError('');
    listWorkloadKpi(month)
      .then((result) => setRows(result.rows))
      .catch((loadError) => setError(getErrorMessage(loadError)));
  }, [month]);
  useEffect(load, [load]);

  const sum = (key: keyof KpiRow) => (rows ?? []).reduce((total, row) => total + Number(row[key]), 0);
  const evaluated = sum('onTime') + sum('late') + sum('lateOpen');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Tính trên task có deadline trong tháng. <b className="text-foreground">Đúng hạn</b> = nộp duyệt lần đầu trước hoặc trong ngày deadline
          (không tính thời gian chờ khách). Xin dời có lý do được duyệt thì tính theo hạn mới – <b className="text-foreground">không tính trễ</b>;
          task đã quá hạn ở dự án có người giám sát thì cần <b className="text-foreground">người giám sát xác nhận</b>, chưa xác nhận vẫn tính trễ. Báo bận không tính trễ.
        </p>
        <label className="flex items-center gap-2 text-sm font-medium">
          Tháng
          <Input type="month" value={month} max={thisMonth()} onChange={(event) => setMonth(event.target.value)} className="w-44" />
        </label>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Tỷ lệ đúng hạn" value={rows ? (evaluated ? `${Math.round((sum('onTime') / evaluated) * 100)}%` : '–') : '–'} icon={Target} tone="indigo" muteWhenZero={false} />
        <StatTile label="Bị tính trễ" value={rows ? sum('late') + sum('lateOpen') : '–'} icon={AlarmClockOff} tone="red" />
        <StatTile label="Dời hạn được duyệt" value={rows ? sum('excused') : '–'} hint="không tính trễ" icon={BadgeCheck} tone="lime" />
        <StatTile label="Báo bận" value={rows ? sum('declined') : '–'} icon={Hand} tone="amber" />
      </section>

      {error ? (
        <EmptyState icon={CalendarCheck2} title="Không tải được KPI" description={error} action={<Button variant="outline" onClick={load}>Thử lại</Button>} />
      ) : rows === null ? (
        <div className="space-y-2">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-14 w-full" />)}</div>
      ) : !rows.length ? (
        <EmptyState icon={CalendarCheck2} title="Chưa có task nào có deadline trong tháng này" />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-card">
          <div className={cn('hidden gap-4 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground md:grid', COLUMNS)}>
            <span>Thành viên</span><span>Tỷ lệ đúng hạn</span>
            <span className="text-right">Đúng hạn</span><span className="text-right">Trễ</span>
            <span className="text-right">Đang trễ</span><span className="text-right">Dời được duyệt</span>
            <span className="text-right">Bị từ chối</span><span className="text-right">Báo bận</span>
          </div>
          <ul className="divide-y">{rows.map((row) => <KpiRowItem key={row.userId} row={row} />)}</ul>
        </div>
      )}
    </div>
  );
}

function KpiRowItem({ row }: { row: KpiRow }) {
  const [open, setOpen] = useState(false);
  const tone = rateTone(row.onTimeRate);
  return (
    <li className="px-4 py-3">
      <div className={cn('grid grid-cols-[minmax(0,1fr)] items-center gap-x-4 gap-y-2', COLUMNS)}>
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar name={row.name} role={row.role} size="md" />
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate text-sm font-medium">
              {row.name}
              {row.role ? <RoleBadge role={row.role} size="sm" /> : null}
            </p>
            <p className="text-xs text-muted-foreground">{row.assigned} task · {row.notDue} chưa tới hạn</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            <span className={cn('block h-full rounded-full', tone.bar)} style={{ width: `${row.onTimeRate ?? 0}%` }} />
          </div>
          <span className={cn('w-12 text-right text-sm font-bold tabular-nums', tone.text)}>{row.onTimeRate === null ? '–' : `${row.onTimeRate}%`}</span>
        </div>
        <Metric label="Đúng hạn" value={row.onTime} tone={row.onTime ? 'text-emerald-600 font-semibold' : undefined} />
        <Metric label="Trễ" value={row.late} tone={row.late ? 'text-danger font-semibold' : undefined} />
        <Metric label="Đang trễ" value={row.lateOpen} tone={row.lateOpen ? 'text-danger font-semibold' : undefined} />
        <Metric label="Dời được duyệt" value={row.excused} tone={row.excused ? 'text-lime-700 font-semibold' : undefined} />
        <Metric label="Bị từ chối" value={row.rejected} />
        <Metric label="Báo bận" value={row.declined} tone={row.declined ? 'text-amber-600 font-semibold' : undefined} />
      </div>
      {row.lateTasks.length ? (
        <div className="mt-2 md:pl-12">
          <button type="button" className="flex items-center gap-1 text-xs font-medium text-danger hover:underline" onClick={() => setOpen((value) => !value)}>
            <ChevronDown className={cn('size-3.5 transition', open && 'rotate-180')} />
            {row.lateTasks.length} task bị tính trễ
          </button>
          {open ? (
            <ul className="mt-1.5 space-y-1">
              {row.lateTasks.map((task) => (
                <li key={task.taskId} className="flex flex-wrap items-center gap-x-2 text-xs">
                  <Link href={`/projects/${task.projectId}?task=${task.taskId}`} className="font-medium text-primary hover:underline">{task.title}</Link>
                  <span className="text-muted-foreground">
                    hạn {formatDate(task.dueDate)} · {task.deliveredAt ? `nộp ${formatDate(task.deliveredAt)}` : 'chưa nộp'}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </li>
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
