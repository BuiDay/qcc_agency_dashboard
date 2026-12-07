'use client';

import Link from 'next/link';
import { UserRoundSearch } from 'lucide-react';
import type { DashboardOverview } from '@/features/dashboard/api/dashboard-api';
import { LeadStatusChip } from '@/features/leads/components/lead-status';
import { formatDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';

/** Khách hàng tiềm năng mới từ landing page: brief chưa liên hệ + 5 brief gần nhất */
export function DashboardLeads({ leads }: { leads: NonNullable<DashboardOverview['leads']> }) {
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-card">
      <header className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-extrabold tracking-tight">
          Khách hàng tiềm năng
          {leads.newCount ? <span className="rounded-full bg-pink-500 px-2 text-xs font-bold text-white tabular-nums">{leads.newCount} mới</span> : null}
        </h2>
        <Link href="/leads" className="text-sm font-semibold text-primary hover:underline">Tất cả</Link>
      </header>
      <p className="mb-3 text-xs text-muted-foreground">
        {leads.thisMonth} brief trong tháng này{leads.newCount ? ` · ${leads.newCount} chưa liên hệ – nên gọi trong ngày` : ''}
      </p>
      {!leads.recent.length ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><UserRoundSearch className="size-4" />Chưa có brief nào từ landing page.</p>
      ) : (
        <ul className="divide-y">
          {leads.recent.map((lead) => (
            <li key={lead.leadId}>
              <Link href={`/leads?lead=${lead.leadId}`} className="flex items-center gap-3 py-2.5 transition hover:opacity-80">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={cn('truncate text-sm font-semibold')}>{lead.brand}</span>
                    <LeadStatusChip status={lead.status} />
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{lead.industry} · {lead.name} · {lead.budget || 'Chưa chọn ngân sách'}</span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(lead.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
