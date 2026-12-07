'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LEAD_STATUS_LABELS, LEAD_STATUS_ORDER, LeadStatus } from '@qcc/shared';
import { BadgeCheck, Inbox, PhoneCall, Search, ShieldAlert, UserRoundSearch } from 'lucide-react';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { StatTile } from '@/components/app/stat-tile';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/dates';
import { LeadDetailSheet } from './lead-detail-sheet';
import { LeadStatusChip } from './lead-status';
import { LeadFilter, useLeads } from './use-leads';

/** Khách hàng tiềm năng: brief gửi từ landing page (chỉ Admin) */
export function LeadsPage() {
  const state = useLeads();
  const router = useRouter();
  const leadParam = useSearchParams().get('lead');
  const counts = state.data?.counts;

  // Mở thẳng 1 khách (từ thông báo "Có brief mới")
  useEffect(() => {
    if (!leadParam) return;
    state.setOpenId(leadParam);
    router.replace('/leads', { scroll: false });
  }, [leadParam]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <PageBody wide className="max-w-6xl">
      <PageHeader eyebrow="Kinh doanh" title="Khách hàng tiềm năng" description="Brief gửi từ landing page – liên hệ sớm, ghi lại quá trình chăm sóc và trạng thái chốt." />
      {!state.allowed ? (
        <EmptyState icon={ShieldAlert} title="Chỉ Admin xem được trang này" />
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Mới – chưa liên hệ" value={counts?.[LeadStatus.New] ?? '–'} icon={Inbox} tone="pink" />
            <StatTile label="Đang trao đổi" value={counts ? counts[LeadStatus.Contacted] + counts[LeadStatus.Proposal] : '–'} icon={PhoneCall} tone="indigo" />
            <StatTile label="Chốt hợp đồng" value={counts?.[LeadStatus.Won] ?? '–'} icon={BadgeCheck} tone="lime" />
            <StatTile label="Tổng brief" value={counts ? Object.values(counts).reduce((sum, value) => sum + value, 0) : '–'} icon={UserRoundSearch} tone="slate" muteWhenZero={false} />
          </section>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <Tabs value={state.filter} onValueChange={(value) => state.setFilter(value as LeadFilter)} className="-mx-1 w-full min-w-0 overflow-x-auto px-1 sm:w-auto">
              <TabsList variant="line" className="w-max">
                <TabsTrigger value="all">Tất cả</TabsTrigger>
                {LEAD_STATUS_ORDER.map((status) => (
                  <TabsTrigger key={status} value={status}>
                    {LEAD_STATUS_LABELS[status]} {counts?.[status] ? <span className="rounded-md bg-muted px-1.5 text-[11px] font-bold text-muted-foreground tabular-nums">{counts[status]}</span> : null}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <label className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={state.query} onChange={(event) => state.setQuery(event.target.value)} placeholder="Tìm thương hiệu, tên, SĐT, email…" className="pl-9" aria-label="Tìm khách hàng" />
            </label>
          </div>

          {state.error ? (
            <EmptyState icon={UserRoundSearch} title="Không tải được danh sách" description={state.error} action={<Button variant="outline" onClick={() => void state.reload()}>Thử lại</Button>} />
          ) : !state.data ? (
            <div className="space-y-2">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-16 w-full" />)}</div>
          ) : !state.data.items.length ? (
            <EmptyState icon={UserRoundSearch} title="Chưa có brief nào" description="Brief khách gửi từ landing page sẽ hiện ở đây, kèm thông báo cho Admin." />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {state.data.items.map((lead) => (
                <li key={lead._id}>
                  <button
                    type="button"
                    onClick={() => state.setOpenId(lead._id)}
                    className="flex w-full flex-col gap-2 rounded-2xl border bg-card p-4 text-left shadow-card transition hover:-translate-y-px hover:border-primary/30 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[15px] font-bold">{lead.brand}</span>
                        <LeadStatusChip status={lead.status} />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {lead.industry} · {lead.name} · {lead.phone}
                      </span>
                      <span className="mt-1 block truncate text-xs">
                        <b className="font-semibold">{lead.package || '—'}</b> · {lead.platforms.join(', ') || '—'} · {lead.budget || 'Chưa chọn ngân sách'}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center justify-between gap-3 text-xs text-muted-foreground sm:flex-col sm:items-end">
                      <span>{formatDateTime(lead.createdAt)}</span>
                      <span>{lead.timing}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <LeadDetailSheet state={state} />
    </PageBody>
  );
}
