'use client';

import Link from 'next/link';
import { InboxItemKind } from '@qcc/shared';
import { ArrowRight, CalendarClock, ClipboardCheck, Hand, Hourglass, ShieldCheck, Target, type LucideIcon } from 'lucide-react';
import { InboxItem, inboxHref } from '@/features/dashboard/api/inbox-api';
import { formatDate, formatDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';

const KINDS: Record<InboxItemKind, { label: string; action: string; icon: LucideIcon; tone: string }> = {
  [InboxItemKind.Review]: { label: 'Chờ duyệt nội bộ', action: 'Duyệt bài', icon: ClipboardCheck, tone: 'bg-status-internal-review text-white' },
  [InboxItemKind.Reschedule]: { label: 'Xin dời deadline', action: 'Xem & duyệt', icon: CalendarClock, tone: 'bg-amber-500 text-white' },
  [InboxItemKind.RescheduleSupervisor]: { label: 'Cần giám sát xác nhận', action: 'Xác nhận', icon: ShieldCheck, tone: 'bg-orange-600 text-white' },
  [InboxItemKind.Declined]: { label: 'Báo bận – cần giao lại', action: 'Xử lý', icon: Hand, tone: 'bg-danger text-white' },
  [InboxItemKind.KpiConfirm]: { label: 'Chờ chốt KPI đợt', action: 'Chốt KPI', icon: Target, tone: 'bg-primary text-white' },
  [InboxItemKind.CycleDelay]: { label: 'Xin gia hạn đợt', action: 'Xem & duyệt', icon: Hourglass, tone: 'bg-violet-600 text-white' },
};

/** "Cần bạn xử lý": việc đang chờ chính mình duyệt / xác nhận (theo vai trò trong từng dự án) */
export function InboxSection({ items }: { items: InboxItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-label="Cần bạn xử lý" className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 sm:p-4">
      <header className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1">
        <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-primary">
          <span className="size-2.5 animate-pulse rounded-full bg-primary" />
          Cần bạn xử lý
          <span className="rounded-full bg-primary px-2 text-xs font-bold text-white tabular-nums">{items.length}</span>
        </h2>
        <p className="text-xs text-muted-foreground">Việc đang chờ bạn duyệt hoặc xác nhận – xử lý sớm để không làm chậm cả team</p>
      </header>
      <ul className="flex flex-col gap-2">
        {items.map((item) => {
          const kind = KINDS[item.kind];
          return (
            <li key={`${item.kind}-${item.taskId ?? item.cycleId}-${item.at}`}>
              <Link
                href={inboxHref(item)}
                className="group flex flex-col gap-2 rounded-xl border bg-card p-3 shadow-card transition hover:-translate-y-px hover:border-primary/30 sm:flex-row sm:items-center sm:gap-4"
              >
                <span className={cn('inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold', kind.tone)}>
                  <kind.icon className="size-3" />{kind.label}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{item.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.projectName}
                    {item.fromName ? ` · ${item.fromName}` : ''}
                    {item.newDueDate ? ` · ${formatDate(item.dueDate, '—')} → ${formatDate(item.newDueDate)}` : ''}
                    {item.note ? ` – “${item.note}”` : ''}
                  </span>
                </span>
                <span className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                  <span className="text-xs text-muted-foreground">{formatDateTime(item.at)}</span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
                    {kind.action}<ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
