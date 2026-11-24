'use client';

import { AcceptanceStatus, TASK_STATUS_ORDER, TaskStatusType, TaskType } from '@qcc/shared';
import { ArrowRightLeft, CalendarClock, MoreHorizontal, Radio } from 'lucide-react';
import type { DragEvent } from 'react';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { isOverdue, StatusDot, TaskChip } from '@/features/tasks/components/task-status';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { daysSince, formatDateTime, formatShortDate } from '@/lib/dates';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

export function initials(name: string) {
  return name.trim().split(/\s+/).at(-1)?.slice(0, 1).toLocaleUpperCase('vi') || '?';
}

interface TaskCardProps {
  task: ApiTask;
  ownerName: string;
  busy: boolean;
  dragging: boolean;
  /** Được kéo/chuyển trạng thái task này */
  canMove: boolean;
  canMoveTo: (status: TaskStatusType) => boolean;
  /** Hiện nút "Tiếp nhận" (người được giao, task chờ tiếp nhận) */
  canAccept: boolean;
  onOpen: () => void;
  onMove: (status: TaskStatusType) => void;
  onAccept: () => void;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDropOnCard: (event: DragEvent<HTMLElement>) => void;
}

export function TaskCard(props: TaskCardProps) {
  const { task } = props;
  const overdue = isOverdue(task);
  const isPublication = task.taskType === TaskType.Publication;
  const waitingDays = task.statusType === TaskStatusType.ClientReview ? daysSince(task.statusChangedAt) : 0;

  return (
    <article
      draggable={props.canMove}
      onDragStart={props.onDragStart}
      onDragEnd={props.onDragEnd}
      onDragOver={(event) => event.preventDefault()}
      onDrop={props.onDropOnCard}
      className={cn(
        'group relative rounded-lg border bg-card p-3 shadow-xs transition hover:border-foreground/20',
        props.canMove && 'cursor-grab active:cursor-grabbing',
        props.dragging && 'opacity-40',
      )}
    >
      {/* Tiêu đề phủ cả thẻ để bấm mở chi tiết */}
      <button
        type="button"
        onClick={props.onOpen}
        className="block w-full pr-6 text-left text-[13px] leading-snug font-medium after:absolute after:inset-0 after:content-['']"
      >
        {task.title}
      </button>

      {props.canMove ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Chuyển trạng thái ${task.title}`}
              disabled={props.busy}
              className="absolute top-2 right-2 z-10 size-6 text-muted-foreground opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 data-[state=open]:opacity-100"
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuLabel className="flex items-center gap-2 text-xs text-muted-foreground">
              <ArrowRightLeft className="size-3.5" />Chuyển sang
            </DropdownMenuLabel>
            {TASK_STATUS_ORDER.map((status) => (
              <DropdownMenuItem
                key={status}
                disabled={status === task.statusType || !props.canMoveTo(status)}
                onSelect={() => props.onMove(status)}
              >
                <StatusDot status={status} />
                {TASK_STATUS_LABELS[status]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-1">
        {overdue ? <TaskChip tone="danger">Quá hạn</TaskChip> : null}
        {task.acceptance.status === AcceptanceStatus.Pending && task.statusType !== TaskStatusType.Done ? (
          <TaskChip tone="warning">Chờ tiếp nhận</TaskChip>
        ) : null}
        {task.acceptance.status === AcceptanceStatus.Declined ? <TaskChip tone="danger">Báo bận</TaskChip> : null}
        {task.statusType === TaskStatusType.ClientReview ? (
          <TaskChip tone="violet">Chờ khách {waitingDays} ngày</TaskChip>
        ) : null}
        {task.revisionCount > 0 ? <TaskChip>Vòng {task.revisionCount + 1}</TaskChip> : null}
        {isPublication ? <TaskChip tone="primary">Lịch lên bài</TaskChip> : null}
      </div>

      <div className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground">
        <Avatar className="size-5">
          <AvatarFallback className="bg-accent text-[10px] font-medium text-accent-foreground">
            {initials(props.ownerName)}
          </AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1 truncate">{props.ownerName}</span>
        {isPublication && task.airAt ? (
          <span className="inline-flex items-center gap-1" title={`Air ${formatDateTime(task.airAt)}`}>
            <Radio className="size-3.5" />{formatShortDate(task.airAt)}
          </span>
        ) : null}
        {task.dueDate ? (
          <span className={cn('inline-flex items-center gap-1', overdue && 'text-danger')} title="Hạn hoàn thành">
            <CalendarClock className="size-3.5" />{formatShortDate(task.dueDate)}
          </span>
        ) : null}
      </div>

      {props.canAccept ? (
        <Button
          size="sm"
          className="relative z-10 mt-3 h-7 w-full"
          disabled={props.busy}
          onClick={props.onAccept}
        >
          {props.busy ? 'Đang tiếp nhận…' : 'Tiếp nhận'}
        </Button>
      ) : null}
    </article>
  );
}
