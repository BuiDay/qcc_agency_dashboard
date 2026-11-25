'use client';

import { AcceptanceStatus, CONTENT_TYPE_LABELS, DueDateChangeStatus, TASK_STATUS_ORDER, TaskStatusType, TaskType, WorkspaceRole } from '@qcc/shared';
import { ArrowRightLeft, CalendarClock, Check, MessageCircle, MoreHorizontal, Paperclip, Radio } from 'lucide-react';
import type { DragEvent } from 'react';
import { type ApiTask, pendingDueDateRequest } from '@/features/tasks/api/tasks-api';
import { isOverdue, STATUS_STYLES, StatusDot, TaskChip } from '@/features/tasks/components/task-status';
import { UserAvatar } from '@/components/app/user-avatar';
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

interface TaskCardProps {
  task: ApiTask;
  ownerName: string;
  ownerRole: WorkspaceRole | null;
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
        'group relative rounded-xl border border-l-4 bg-card p-3.5 shadow-card transition hover:-translate-y-px hover:shadow-md',
        overdue ? 'border-l-danger' : STATUS_STYLES[task.statusType].edge,
        props.canMove && 'cursor-grab active:cursor-grabbing',
        props.dragging && 'opacity-40',
      )}
    >
      {/* Tiêu đề phủ cả thẻ để bấm mở chi tiết */}
      <button
        type="button"
        onClick={props.onOpen}
        className="block w-full pr-6 text-left text-sm leading-snug font-bold after:absolute after:inset-0 after:content-['']"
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
        {(() => {
          const request = pendingDueDateRequest(task);
          if (!request) return null;
          return <TaskChip tone="warning">{request.status === DueDateChangeStatus.LeaderApproved ? 'Chờ giám sát' : 'Xin dời hạn'}</TaskChip>;
        })()}
        {task.statusType === TaskStatusType.ClientReview ? (
          <TaskChip tone="violet">Chờ khách {waitingDays} ngày</TaskChip>
        ) : null}
        {task.revisionCount > 0 ? <TaskChip>Vòng {task.revisionCount + 1}</TaskChip> : null}
        {isPublication ? (
          <TaskChip tone="primary">{task.contentType ? CONTENT_TYPE_LABELS[task.contentType] : 'Lịch lên bài'}</TaskChip>
        ) : null}
        {isPublication && task.airedAt ? <TaskChip tone="success">Đã air</TaskChip> : null}
      </div>

      <div className="mt-2.5 flex items-center gap-2 text-xs text-muted-foreground">
        <UserAvatar name={props.ownerName} role={props.ownerRole} size="xs" />
        <span className="min-w-0 flex-1 truncate">{props.ownerName}</span>
        {task.commentCount ? (
          <span className="inline-flex items-center gap-0.5 font-semibold text-sky-600" title={`${task.commentCount} bình luận`}>
            <MessageCircle className="size-3.5" />{task.commentCount}
          </span>
        ) : null}
        {task.attachmentCount ? (
          <span className="inline-flex items-center gap-0.5 font-semibold text-primary" title={`${task.attachmentCount} link đính kèm`}>
            <Paperclip className="size-3.5" />{task.attachmentCount}
          </span>
        ) : null}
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
          variant="secondary"
          className="relative z-10 mt-3 h-7 w-full bg-accent text-accent-foreground hover:bg-accent/70"
          disabled={props.busy}
          onClick={props.onAccept}
        >
          <Check />
          {props.busy ? 'Đang tiếp nhận…' : 'Tiếp nhận'}
        </Button>
      ) : null}
    </article>
  );
}
