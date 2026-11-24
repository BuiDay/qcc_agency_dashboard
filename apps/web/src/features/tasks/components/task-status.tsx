import { AcceptanceStatus, TaskStatusType, TaskType } from '@qcc/shared';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

/** Class Tailwind theo trạng thái (viết đầy đủ để Tailwind quét được) */
export const STATUS_STYLES: Record<TaskStatusType, { dot: string; text: string; soft: string; column: string; bar: string; edge: string }> = {
  [TaskStatusType.Todo]: { dot: 'bg-status-todo', text: 'text-status-todo', soft: 'bg-status-todo/10', column: 'bg-slate-100/80 border-slate-200', bar: 'bg-status-todo', edge: 'border-l-status-todo' },
  [TaskStatusType.InProgress]: { dot: 'bg-status-in-progress', text: 'text-status-in-progress', soft: 'bg-status-in-progress/10', column: 'bg-indigo-50 border-indigo-100', bar: 'bg-status-in-progress', edge: 'border-l-status-in-progress' },
  [TaskStatusType.InternalReview]: { dot: 'bg-status-internal-review', text: 'text-status-internal-review', soft: 'bg-status-internal-review/10', column: 'bg-amber-50 border-amber-100', bar: 'bg-status-internal-review', edge: 'border-l-status-internal-review' },
  [TaskStatusType.ClientReview]: { dot: 'bg-status-client-review', text: 'text-status-client-review', soft: 'bg-status-client-review/10', column: 'bg-violet-50 border-violet-100', bar: 'bg-status-client-review', edge: 'border-l-status-client-review' },
  [TaskStatusType.Revision]: { dot: 'bg-status-revision', text: 'text-status-revision', soft: 'bg-status-revision/10', column: 'bg-rose-50 border-rose-100', bar: 'bg-status-revision', edge: 'border-l-status-revision' },
  [TaskStatusType.Done]: { dot: 'bg-status-done', text: 'text-status-done', soft: 'bg-status-done/10', column: 'bg-emerald-50 border-emerald-100', bar: 'bg-status-done', edge: 'border-l-status-done' },
};

export function StatusDot({ status, className }: { status: TaskStatusType; className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block size-2 shrink-0 rounded-full', STATUS_STYLES[status].dot, className)} />;
}

/** Nhãn trạng thái: chấm màu + chữ, nền nhạt */
export function StatusBadge({ status, className }: { status: TaskStatusType; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap',
        STATUS_STYLES[status].soft,
        STATUS_STYLES[status].text,
        className,
      )}
    >
      <StatusDot status={status} />
      {TASK_STATUS_LABELS[status]}
    </span>
  );
}

/** Nhãn phụ nhỏ trên thẻ/chi tiết: quá hạn, chờ tiếp nhận, vòng sửa... */
export function TaskChip({
  tone = 'muted',
  children,
  className,
}: {
  tone?: 'muted' | 'danger' | 'warning' | 'primary' | 'violet';
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    muted: 'bg-muted text-muted-foreground',
    danger: 'bg-danger/10 text-danger',
    warning: 'bg-warning/10 text-warning',
    primary: 'bg-accent text-accent-foreground',
    violet: 'bg-status-client-review/10 text-status-client-review',
  };
  return (
    <span className={cn('inline-flex h-5 items-center rounded px-1.5 text-[11px] font-medium whitespace-nowrap', tones[tone], className)}>
      {children}
    </span>
  );
}

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  [TaskType.Normal]: 'Công việc',
  [TaskType.Publication]: 'Lịch lên bài',
};

export const ACCEPTANCE_LABELS: Record<AcceptanceStatus, string> = {
  [AcceptanceStatus.Pending]: 'Chờ tiếp nhận',
  [AcceptanceStatus.Accepted]: 'Đã tiếp nhận',
  [AcceptanceStatus.Declined]: 'Báo bận',
};

/** Task quá hạn: có hạn, chưa xong, hạn trước hôm nay */
export function isOverdue(task: Pick<ApiTask, 'dueDate' | 'statusType'>): boolean {
  if (!task.dueDate || task.statusType === TaskStatusType.Done) return false;
  const due = new Date(task.dueDate);
  const today = new Date();
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return due < today;
}
