'use client';

import Link from 'next/link';
import { DueDateChangeStatus } from '@qcc/shared';
import { ArrowRight, CalendarClock, CircleCheckBig, Hand, Hourglass } from 'lucide-react';
import type { DashboardOverview } from '@/features/dashboard/api/dashboard-api';
import { UserAvatar } from '@/components/app/user-avatar';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

const taskHref = (projectId: string, taskId: string) => `/projects/${projectId}?task=${taskId}`;

/** "Cần xử lý": xin dời deadline, xin gia hạn đợt, task bị báo bận */
export function DashboardAttention({ attention }: { attention: DashboardOverview['attention'] }) {
  const { rescheduleRequests, cycleDelays, declinedTasks } = attention;
  const total = rescheduleRequests.length + cycleDelays.length + declinedTasks.length;

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-card lg:col-span-2">
      <header className="mb-4 flex items-center gap-2">
        <h2 className="text-base font-extrabold tracking-tight">Cần xử lý</h2>
        <span className={cn('rounded-full px-2 text-xs font-bold tabular-nums', total ? 'bg-danger text-white' : 'bg-muted text-muted-foreground')}>{total}</span>
      </header>

      {!total ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-6 text-sm font-medium text-emerald-700">
          <CircleCheckBig className="size-5" />Không có yêu cầu nào đang chờ. Mọi thứ đang trong tầm kiểm soát.
        </p>
      ) : (
        <div className="space-y-5">
          <Group icon={CalendarClock} tone="text-amber-600" title="Xin dời deadline" count={rescheduleRequests.length}>
            {rescheduleRequests.map((item) => (
              <Row key={item.taskId} href={taskHref(item.projectId, item.taskId)}>
                <UserAvatar name={item.owner.name} role={item.owner.role} size="sm" />
                <Main title={item.title} meta={`${item.projectName} · ${item.owner.name}${item.reason ? ` – “${item.reason}”` : ''}`} />
                <span className="flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums">
                  <span className="text-muted-foreground line-through">{formatDate(item.dueDate ?? undefined, '—')}</span>
                  <ArrowRight className="size-3" />
                  {formatDate(item.newDueDate)}
                </span>
                {item.status === DueDateChangeStatus.LeaderApproved ? (
                  <Badge tone={item.needsMe ? 'bg-orange-500 text-white' : 'bg-orange-100 text-orange-800'}>
                    {item.needsMe ? 'Cần bạn xác nhận' : 'Chờ giám sát'}
                  </Badge>
                ) : (
                  <Badge tone="bg-amber-100 text-amber-800">Chờ duyệt</Badge>
                )}
              </Row>
            ))}
          </Group>

          <Group icon={Hourglass} tone="text-violet-600" title="Xin gia hạn đợt" count={cycleDelays.length}>
            {cycleDelays.map((item) => (
              <Row key={`${item.cycleId}-${item.requestedAt}`} href={`/projects/${item.projectId}`}>
                <UserAvatar name={item.requestedBy.name} role={item.requestedBy.role} size="sm" />
                <Main title={`${item.projectName} · ${item.cycleName}`} meta={`${item.requestedBy.name} – “${item.reason}”`} />
                <span className="shrink-0 text-xs text-muted-foreground">nghiệm thu {formatDate(item.acceptanceDueDate)}</span>
                <Badge tone="bg-violet-600 text-white">Cần Admin duyệt</Badge>
              </Row>
            ))}
          </Group>

          <Group icon={Hand} tone="text-danger" title="Báo bận – cần giao lại" count={declinedTasks.length}>
            {declinedTasks.map((item) => (
              <Row key={item.taskId} href={taskHref(item.projectId, item.taskId)}>
                <UserAvatar name={item.owner.name} role={item.owner.role} size="sm" />
                <Main title={item.title} meta={`${item.projectName} · ${item.owner.name}${item.reason ? ` – “${item.reason}”` : ''}`} />
                <span className="shrink-0 text-xs text-muted-foreground">hạn {formatDate(item.dueDate ?? undefined, '—')}</span>
              </Row>
            ))}
          </Group>
        </div>
      )}
    </section>
  );
}

function Group({ icon: Icon, tone, title, count, children }: { icon: typeof Hand; tone: string; title: string; count: number; children: React.ReactNode }) {
  if (!count) return null;
  return (
    <div>
      <h3 className={cn('mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase', tone)}>
        <Icon className="size-3.5" />{title}<span className="text-muted-foreground tabular-nums">({count})</span>
      </h3>
      <ul className="divide-y rounded-xl border">{children}</ul>
    </div>
  );
}

function Row({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 transition hover:bg-accent/60 sm:flex-nowrap">
        {children}
      </Link>
    </li>
  );
}

function Main({ title, meta }: { title: string; meta: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-semibold">{title}</span>
      <span className="block truncate text-xs text-muted-foreground">{meta}</span>
    </span>
  );
}

function Badge({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap', tone)}>{children}</span>;
}
