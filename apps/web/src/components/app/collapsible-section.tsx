'use client';

import { useState } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface CollapsibleSectionProps {
  title: string;
  /** Số mục, hiện cạnh tiêu đề */
  count?: number;
  icon?: LucideIcon;
  /** Mặc định đóng */
  defaultOpen?: boolean;
  children: React.ReactNode;
  ariaLabel?: string;
}

/** Mục phụ thu gọn được (lịch sử, các vòng…): mặc định ẩn, bấm tiêu đề để xem */
export function CollapsibleSection({ title, count, icon: Icon, defaultOpen = false, children, ariaLabel }: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section aria-label={ariaLabel ?? title}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 -mx-2 text-left text-xs font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
      >
        {Icon ? <Icon className="size-3.5" /> : null}
        {title}
        {count !== undefined ? <span className="tabular-nums">({count})</span> : null}
        <span className="ml-auto inline-flex items-center gap-1 font-medium text-primary">
          {open ? 'Ẩn' : 'Xem'}
          <ChevronDown className={cn('size-3.5 transition', open && 'rotate-180')} />
        </span>
      </button>
      {open ? <div className="mt-2">{children}</div> : null}
    </section>
  );
}
