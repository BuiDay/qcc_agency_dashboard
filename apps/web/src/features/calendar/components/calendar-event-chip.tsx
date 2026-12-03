'use client';

import { CONTENT_TYPE_LABELS } from '@qcc/shared';
import { Radio } from 'lucide-react';
import type { CalendarTask } from '@/features/calendar/api/calendar-api';
import { isOverdue, STATUS_STYLES, StatusDot } from '@/features/tasks/components/task-status';
import type { CalendarEvent } from '@/features/tasks/lib/calendar-grid';
import { projectColor } from '@/components/app/user-avatar';
import { formatTime } from '@/lib/dates';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

/** 1 sự kiện trên lịch: vạch màu dự án + trạng thái; Air có giờ; hạn đã quá → chữ đỏ. Bấm mở chi tiết task bên phải. */
export function CalendarEventChip({
  event,
  compact = false,
  onOpen,
}: {
  event: CalendarEvent<CalendarTask>;
  compact?: boolean;
  onOpen: (task: CalendarTask) => void;
}) {
  const { task, kind, at } = event;
  const late = kind === 'due' && isOverdue(task);
  return (
    <button
      type="button"
      onClick={() => onOpen(task)}
      title={`${kind === 'air' ? 'Lịch air' : 'Hạn công việc'} · ${task.projectName} · ${task.title} · ${task.ownerName} · ${TASK_STATUS_LABELS[task.statusType]}`}
      className={cn(
        'flex w-full min-w-0 gap-1.5 overflow-hidden rounded-md text-left leading-tight transition hover:brightness-95',
        compact ? 'px-1.5 py-1 text-[11px]' : 'px-2.5 py-2 text-sm',
        STATUS_STYLES[task.statusType].soft,
      )}
    >
      {/* Vạch màu dự án */}
      <span className={cn('w-1 shrink-0 self-stretch rounded-full', projectColor(task.projectName).tile)} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 font-semibold">
          <StatusDot status={task.statusType} className="size-1.5 shrink-0" />
          {kind === 'air' ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 text-primary">
              <Radio className="size-3" />{formatTime(at)}{task.contentType ? ` · ${CONTENT_TYPE_LABELS[task.contentType]}` : ''}
            </span>
          ) : null}
          <span className={cn('truncate', late && 'text-danger')}>{task.title}</span>
        </span>
        <span className="block truncate text-muted-foreground">
          {task.projectName}{compact ? '' : ` · ${task.ownerName}`}
        </span>
        {compact ? <span className="block truncate text-muted-foreground">{task.ownerName}</span> : null}
      </span>
    </button>
  );
}
