'use client';

import Link from 'next/link';
import { AcceptanceStatus, DueDateChangeStatus, SUBMITTABLE_STATUSES, TaskStatusType, TaskType } from '@qcc/shared';
import { Check, ChevronRight, Radio, Send } from 'lucide-react';
import { type ApiTask, pendingDueDateRequest } from '@/features/tasks/api/tasks-api';
import { STATUS_STYLES, StatusBadge, TaskChip } from '@/features/tasks/components/task-status';
import { RescheduleButton } from '@/features/tasks/components/reschedule-button';
import { Button } from '@/components/ui/button';
import { daysSince, formatDateTime, formatShortDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { dueGroup } from './use-my-tasks';

interface MyTaskRowProps {
  task: ApiTask;
  projectName: string;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onSubmit: () => void;
  onReschedule?: (dueDateIso: string, reason: string) => Promise<boolean>;
}

/** Nhãn hạn dễ đọc: "Hôm nay", "Quá hạn 2 ngày", "28/11" */
function dueLabel(task: ApiTask) {
  if (!task.dueDate) return null;
  const group = dueGroup(task);
  if (group === 'today') return { text: 'Hôm nay', tone: 'text-warning font-medium' };
  if (group === 'overdue') return { text: `Quá hạn ${daysSince(task.dueDate)} ngày`, tone: 'text-danger font-medium' };
  return { text: formatShortDate(task.dueDate), tone: 'text-muted-foreground' };
}

/** 1 dòng task: bấm để mở trong dự án; nút nhanh theo bước quy trình */
export function MyTaskRow({ task, projectName, busy, onAccept, onDecline, onSubmit, onReschedule }: MyTaskRowProps) {
  const pending = task.acceptance.status === AcceptanceStatus.Pending && task.statusType !== TaskStatusType.Done;
  const canSubmit = task.acceptance.status === AcceptanceStatus.Accepted && SUBMITTABLE_STATUSES.includes(task.statusType);
  const due = dueLabel(task);
  const pendingRequest = pendingDueDateRequest(task);

  return (
    <li
      className={cn(
        'group relative flex flex-col gap-3 rounded-2xl border border-l-4 bg-card p-4 shadow-card transition hover:-translate-y-px hover:border-primary/30 sm:flex-row sm:items-center sm:gap-4',
        // Viền trái: đỏ nếu quá hạn, còn lại theo màu trạng thái
        dueGroup(task) === 'overdue' ? 'border-l-danger' : dueGroup(task) === 'today' ? 'border-l-amber-500' : STATUS_STYLES[task.statusType].edge,
      )}
    >
      <div className="min-w-0 flex-1">
        <Link
          href={`/projects/${task.projectId}?task=${task._id}`}
          className="block truncate text-[15px] font-bold after:absolute after:inset-0 after:rounded-2xl after:content-['']"
        >
          {task.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="truncate">{projectName}</span>
          {task.statusType === TaskStatusType.ClientReview ? (
            <TaskChip tone="violet">Chờ khách {daysSince(task.statusChangedAt)} ngày</TaskChip>
          ) : null}
          {task.revisionCount > 0 && task.statusType !== TaskStatusType.Done ? <TaskChip>Vòng {task.revisionCount + 1}</TaskChip> : null}
          {task.acceptance.status === AcceptanceStatus.Declined ? <TaskChip tone="danger">Đã báo bận</TaskChip> : null}
          {pendingRequest ? <TaskChip tone="warning">
              {pendingRequest.status === DueDateChangeStatus.LeaderApproved ? 'Chờ giám sát xác nhận' : 'Chờ duyệt'} dời hạn → {formatShortDate(pendingRequest.newDueDate)}
            </TaskChip> : null}
          {task.taskType === TaskType.Publication && task.airAt ? (
            <span className="inline-flex items-center gap-1"><Radio className="size-3" />Air {formatDateTime(task.airAt)}</span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <StatusBadge status={task.statusType} />
        {due ? <span className={cn('text-xs font-semibold whitespace-nowrap tabular-nums sm:min-w-28 sm:text-right', due.tone)}>{due.text}</span> : <span className="hidden sm:block sm:w-28" />}
        {/* Nút nhanh nằm trên lớp link phủ dòng */}
        <div className="relative z-10 ml-auto flex shrink-0 justify-end gap-1.5 sm:min-w-44">
          {pending ? (
            <>
              <Button size="sm" variant="ghost" className="h-7" disabled={busy} onClick={onDecline}>Báo bận</Button>
              <Button size="sm" className="h-7" disabled={busy} onClick={onAccept}><Check />Tiếp nhận</Button>
            </>
          ) : canSubmit ? (
            <>
              {/* Quá hạn → nút đỏ "Trễ deadline – dời hạn"; chưa quá hạn vẫn dời được */}
              {onReschedule && !pendingRequest ? <RescheduleButton task={task} size="xs" asRequest busy={busy} onConfirm={onReschedule} /> : null}
              <Button size="sm" variant="outline" className="h-7" disabled={busy} onClick={onSubmit}><Send />Nộp duyệt</Button>
            </>
          ) : (
            <ChevronRight className="size-4 text-muted-foreground/50 group-hover:text-muted-foreground" />
          )}
        </div>
      </div>
    </li>
  );
}
