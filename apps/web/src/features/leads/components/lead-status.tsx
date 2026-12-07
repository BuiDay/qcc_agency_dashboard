import { LEAD_STATUS_LABELS, LeadStatus } from '@qcc/shared';
import { cn } from '@/lib/utils';

/** Màu trạng thái chăm sóc khách hàng (class viết đủ để Tailwind quét) */
export const LEAD_STATUS_STYLES: Record<LeadStatus, { chip: string; dot: string }> = {
  [LeadStatus.New]: { chip: 'bg-pink-500 text-white', dot: 'bg-pink-500' },
  [LeadStatus.Contacted]: { chip: 'bg-sky-500 text-white', dot: 'bg-sky-500' },
  [LeadStatus.Proposal]: { chip: 'bg-amber-400 text-amber-950', dot: 'bg-amber-400' },
  [LeadStatus.Won]: { chip: 'bg-emerald-500 text-white', dot: 'bg-emerald-500' },
  [LeadStatus.Lost]: { chip: 'bg-slate-300 text-slate-700', dot: 'bg-slate-400' },
};

export function LeadStatusChip({ status, className }: { status: LeadStatus; className?: string }) {
  return (
    <span className={cn('inline-flex h-5 items-center rounded-full px-2 text-[11px] font-bold whitespace-nowrap', LEAD_STATUS_STYLES[status].chip, className)}>
      {LEAD_STATUS_LABELS[status]}
    </span>
  );
}
