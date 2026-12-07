'use client';

import { useState } from 'react';
import { LEAD_STATUS_LABELS, LEAD_STATUS_ORDER, LeadStatus } from '@qcc/shared';
import { ExternalLink, Loader2, Mail, MessageCircle, Phone, Send } from 'lucide-react';
import type { ApiLead } from '@/features/leads/api/leads-api';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { LEAD_STATUS_STYLES, LeadStatusChip } from './lead-status';
import type { LeadsState } from './use-leads';

const NONE = '__none__';
/** Số điện thoại → dạng zalo.me (bỏ khoảng trắng, +84 → 0) */
const zaloLink = (phone: string) => `https://zalo.me/${phone.replace(/[^\d+]/g, '').replace(/^\+84/, '0')}`;

/** Chi tiết brief + chăm sóc khách hàng (trạng thái, người phụ trách, ghi chú) */
export function LeadDetailSheet({ state }: { state: LeadsState }) {
  const lead = state.detail;
  return (
    <Sheet open={Boolean(state.openId)} onOpenChange={(open) => !open && state.setOpenId(null)}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl">
        <SheetHeader className="border-b px-5 py-3.5">
          <SheetDescription className="text-xs">Khách hàng tiềm năng · brief từ landing page</SheetDescription>
          <SheetTitle>{lead?.brand ?? 'Đang tải…'}</SheetTitle>
        </SheetHeader>
        {!lead ? (
          <div className="grid flex-1 place-items-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <LeadBody lead={lead} state={state} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function LeadBody({ lead, state }: { lead: ApiLead; state: LeadsState }) {
  const [note, setNote] = useState('');
  return (
    <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
      {/* Liên hệ nhanh */}
      <section className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-extrabold">{lead.name}</h3>
          <LeadStatusChip status={lead.status} />
          <span className="ml-auto text-xs text-muted-foreground">Gửi lúc {formatDateTime(lead.createdAt)}</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{lead.phone} · {lead.email}{lead.channel ? ` · ưu tiên: ${lead.channel}` : ''}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" asChild><a href={`tel:${lead.phone}`}><Phone />Gọi</a></Button>
          <Button size="sm" variant="outline" asChild><a href={zaloLink(lead.phone)} target="_blank" rel="noopener noreferrer"><MessageCircle />Zalo</a></Button>
          <Button size="sm" variant="outline" asChild><a href={`mailto:${lead.email}`}><Mail />Email</a></Button>
        </div>
      </section>

      {/* Chăm sóc */}
      <section className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">
          Trạng thái
          <Select value={lead.status} disabled={state.saving} onValueChange={(value) => void state.changeStatus(value as LeadStatus)}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEAD_STATUS_ORDER.map((status) => (
                <SelectItem key={status} value={status}><span className={cn('size-2 rounded-full', LEAD_STATUS_STYLES[status].dot)} />{LEAD_STATUS_LABELS[status]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          Người phụ trách
          <Select value={lead.assigneeId ?? NONE} disabled={state.saving} onValueChange={(value) => void state.assign(value === NONE ? null : value)}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Chưa giao</SelectItem>
              {state.staff.map((person) => <SelectItem key={person.userId} value={person.userId}>{person.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
      </section>

      {/* Nội dung brief theo 5 bước của form */}
      <Section title="1. Thông tin chung">
        <Row label="Thương hiệu" value={lead.brand} />
        <Row label="Lĩnh vực" value={lead.industry} />
        <Row label="Thị trường" value={lead.market} />
        <Row label="Kênh hiện tại" value={lead.links} link />
      </Section>
      <Section title="2. Loại hình & mục tiêu">
        <Row label="Loại hình" value={lead.brandType} />
        <Row label="Mục tiêu" value={lead.goals.join(' · ')} />
      </Section>
      <Section title="3. Gói dịch vụ & phạm vi">
        <Row label="Nền tảng" value={lead.platforms.join(' · ')} />
        <Row label="Gói giải pháp" value={lead.package} />
        <Row label="Số lượng / tháng" value={[lead.qVideo !== undefined ? `${lead.qVideo} video` : '', lead.qPost !== undefined ? `${lead.qPost} bài` : ''].filter(Boolean).join(' · ')} />
      </Section>
      <Section title="4. Ngân sách & thời gian">
        <Row label="Ngân sách / tháng" value={lead.budget} />
        <Row label="Bắt đầu" value={lead.timing} />
      </Section>
      {lead.note ? (
        <Section title="Ghi chú của khách">
          <p className="text-sm whitespace-pre-line">{lead.note}</p>
        </Section>
      ) : null}
      {lead.utm && (lead.utm.source || lead.utm.campaign) ? (
        <p className="text-xs text-muted-foreground">Nguồn: {[lead.utm.source, lead.utm.medium, lead.utm.campaign].filter(Boolean).join(' / ')}</p>
      ) : null}

      {/* Lịch sử chăm sóc */}
      <section className="space-y-2">
        <h4 className="text-xs font-semibold text-muted-foreground">Lịch sử chăm sóc ({lead.notes?.length ?? 0})</h4>
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (note.trim()) void state.addNote(note.trim()).then((ok) => ok && setNote(''));
          }}
        >
          <Textarea rows={2} value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} placeholder="VD: Đã gọi, hẹn gửi báo giá thứ Sáu…" className="bg-card" />
          <Button type="submit" size="icon" className="size-10" disabled={state.saving || !note.trim()} aria-label="Thêm ghi chú"><Send /></Button>
        </form>
        <ol className="space-y-2">
          {[...(lead.notes ?? [])].reverse().map((item) => (
            <li key={item._id} className={cn('rounded-lg px-3 py-2 text-sm', item.kind === 'status' ? 'bg-muted/60 text-muted-foreground' : 'bg-muted')}>
              <p className="whitespace-pre-line">{item.kind === 'status' ? `Đổi trạng thái: ${item.body}` : item.body}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.byName} · {formatDateTime(item.at)}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h4 className="text-xs font-bold tracking-wide text-primary uppercase">{title}</h4>
      <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5 text-sm">{children}</dl>
    </section>
  );
}

function Row({ label, value, link }: { label: string; value?: string; link?: boolean }) {
  const url = link && value && /^https?:\/\//i.test(value) ? value : null;
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">
        {!value ? <span className="text-muted-foreground">—</span> : url ? (
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{value}<ExternalLink className="size-3" /></a>
        ) : value}
      </dd>
    </>
  );
}
