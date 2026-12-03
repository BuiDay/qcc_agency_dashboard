import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Bảng màu ô số liệu: nền nhạt + biểu tượng nền đậm (viết đủ class để Tailwind quét được) */
const TONES = {
  indigo: { box: 'border-indigo-100 bg-indigo-50/80', icon: 'bg-primary text-white', value: 'text-primary' },
  lime: { box: 'border-lime-200 bg-lime-50', icon: 'bg-highlight text-highlight-foreground', value: 'text-lime-700' },
  red: { box: 'border-red-100 bg-red-50/80', icon: 'bg-danger text-white', value: 'text-danger' },
  amber: { box: 'border-amber-100 bg-amber-50/80', icon: 'bg-amber-500 text-white', value: 'text-amber-600' },
  violet: { box: 'border-violet-100 bg-violet-50/80', icon: 'bg-status-client-review text-white', value: 'text-status-client-review' },
  pink: { box: 'border-pink-100 bg-pink-50/80', icon: 'bg-pink-500 text-white', value: 'text-pink-600' },
  slate: { box: 'border-slate-200 bg-slate-50', icon: 'bg-slate-400 text-white', value: 'text-slate-600' },
} as const;

export type StatTone = keyof typeof TONES;

interface StatTileProps {
  label: string;
  value: number | string;
  hint?: string;
  icon: LucideIcon;
  tone: StatTone;
  /** Số 0 thì hiện màu chữ thường cho đỡ rối mắt */
  muteWhenZero?: boolean;
  onClick?: () => void;
  className?: string;
}

/** Ô số liệu có màu theo ý nghĩa (quá hạn đỏ, hôm nay vàng, chờ khách tím…) */
export function StatTile({ label, value, hint, icon: Icon, tone, muteWhenZero = true, onClick, className }: StatTileProps) {
  const colors = TONES[tone];
  const muted = muteWhenZero && value === 0;
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3.5 rounded-2xl border p-4 text-left transition',
        muted ? 'border-border bg-card' : colors.box,
        onClick && 'hover:-translate-y-0.5 hover:shadow-card',
        className,
      )}
    >
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl shadow-sm', muted ? 'bg-muted text-muted-foreground shadow-none' : colors.icon)}>
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className={cn('block text-2xl leading-tight font-extrabold tracking-tight tabular-nums', muted ? 'text-foreground' : colors.value)}>
          {value}
        </span>
        <span className="block text-xs leading-tight font-semibold text-foreground/70">{label}</span>
        {hint ? <span className="block truncate text-[11px] text-muted-foreground">{hint}</span> : null}
      </span>
    </Tag>
  );
}
