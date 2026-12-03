'use client';

import Link from 'next/link';
import { Hourglass, UsersRound } from 'lucide-react';
import type { DashboardOverview } from '@/features/dashboard/api/dashboard-api';
import { STATUS_STYLES } from '@/features/tasks/components/task-status';
import { RoleBadge } from '@/components/app/role';
import { UserAvatar } from '@/components/app/user-avatar';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

function Panel({ title, action, children, className }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-2xl border bg-card p-5 shadow-card', className)}>
      <header className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold tracking-tight">{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Phân bố trạng thái task trong các đợt đang chạy: 1 thanh chồng + chú thích có số */
export function StatusBreakdown({ items }: { items: DashboardOverview['statusBreakdown'] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return (
    <Panel title="Trạng thái công việc">
      {!total ? (
        <p className="text-sm text-muted-foreground">Chưa có task trong các đợt đang chạy.</p>
      ) : (
        <>
          <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label="Phân bố trạng thái task">
            {items.map((item) =>
              item.count ? (
                <span key={item.statusType} className={STATUS_STYLES[item.statusType].bar} style={{ width: `${(item.count / total) * 100}%` }} title={`${TASK_STATUS_LABELS[item.statusType]}: ${item.count}`} />
              ) : null,
            )}
          </div>
          <ul className="mt-4 space-y-2">
            {items.map((item) => (
              <li key={item.statusType} className="flex items-center gap-2 text-sm">
                <span className={cn('size-2.5 rounded-sm', STATUS_STYLES[item.statusType].dot)} />
                <span className="flex-1">{TASK_STATUS_LABELS[item.statusType]}</span>
                <span className="font-bold tabular-nums">{item.count}</span>
                <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{Math.round((item.count / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

/** Task chờ khách duyệt lâu nhất – để Leader nhắc khách */
export function ClientWaits({ items }: { items: DashboardOverview['clientWaits'] }) {
  return (
    <Panel title="Chờ khách duyệt lâu nhất">
      {!items.length ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Hourglass className="size-4" />Không có bài nào đang chờ khách.</p>
      ) : (
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.taskId}>
              <Link href={`/projects/${item.projectId}?task=${item.taskId}`} className="flex items-center gap-3 py-2.5 transition hover:opacity-80">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.projectName} · {item.owner.name}</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
                    item.waitingDays >= 5 ? 'bg-red-100 text-danger' : item.waitingDays >= 3 ? 'bg-amber-100 text-amber-700' : 'bg-violet-100 text-status-client-review',
                  )}
                >
                  {item.waitingDays} ngày
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Nhân sự nhiều việc / nhiều việc trễ nhất */
export function PeopleLoad({ items }: { items: DashboardOverview['people'] }) {
  const max = Math.max(1, ...items.map((item) => item.open));
  return (
    <Panel title="Nhân sự đang nhiều việc" action={<Link href="/workload" className="text-sm font-semibold text-primary hover:underline">Workload & KPI</Link>}>
      {!items.length ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><UsersRound className="size-4" />Chưa có task đang mở.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.userId} className="flex items-center gap-3">
              <UserAvatar name={item.name} role={item.role} size="md" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold">{item.name}</span>
                  {item.role ? <RoleBadge role={item.role} size="sm" /> : null}
                </span>
                <span className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-muted">
                  <span className="bg-danger" style={{ width: `${(item.overdue / max) * 100}%` }} />
                  <span className="bg-status-in-progress" style={{ width: `${((item.open - item.overdue) / max) * 100}%` }} />
                </span>
              </span>
              <span className="w-20 shrink-0 text-right text-xs tabular-nums">
                <b className="text-sm">{item.open}</b> việc
                {item.overdue ? <span className="block font-semibold text-danger">{item.overdue} quá hạn</span> : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
