'use client';

import { TASK_STATUS_ORDER } from '@qcc/shared';
import { Radio } from 'lucide-react';
import { STATUS_STYLES } from '@/features/tasks/components/task-status';
import { projectColor } from '@/components/app/user-avatar';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

/** Chú thích màu lịch tổng: nền thẻ = trạng thái, vạch trái = dự án, chữ đỏ = quá hạn */
export function CalendarLegend({ projects }: { projects: [string, string][] }) {
  return (
    <div className="space-y-2 border-b bg-muted/30 px-4 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="w-24 shrink-0 font-semibold text-muted-foreground">Nền = trạng thái</span>
        {TASK_STATUS_ORDER.map((status) => (
          <span key={status} className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium', STATUS_STYLES[status].soft)}>
            <span className={cn('size-1.5 rounded-full', STATUS_STYLES[status].dot)} />
            {TASK_STATUS_LABELS[status]}
          </span>
        ))}
      </div>
      {projects.length ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="w-24 shrink-0 font-semibold text-muted-foreground">Vạch = dự án</span>
          {projects.map(([id, name]) => (
            <span key={id} className="inline-flex items-center gap-1.5">
              <span className={cn('h-3 w-1 rounded-full', projectColor(name).tile)} />
              {name}
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
        <span className="w-24 shrink-0 font-semibold">Ký hiệu</span>
        <span className="inline-flex items-center gap-1"><Radio className="size-3 text-primary" />Giờ air · loại nội dung</span>
        <span><span className="font-semibold text-danger">Chữ đỏ</span> = quá hạn</span>
      </div>
    </div>
  );
}
