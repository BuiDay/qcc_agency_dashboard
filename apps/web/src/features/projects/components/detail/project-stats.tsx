import { AcceptanceStatus, TaskStatusType } from '@qcc/shared';
import { AlertTriangle, Hourglass, Inbox, ListChecks } from 'lucide-react';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { isOverdue } from '@/features/tasks/components/task-status';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

/** Số liệu nhanh của đợt đang xem: mỗi chỉ số 1 thẻ */
export function ProjectStats({ tasks, mineOnly }: { tasks: ApiTask[]; mineOnly: boolean }) {
  const done = tasks.filter((task) => task.statusType === TaskStatusType.Done).length;
  const overdue = tasks.filter(isOverdue).length;
  const pending = tasks.filter(
    (task) => task.acceptance.status === AcceptanceStatus.Pending && task.statusType !== TaskStatusType.Done,
  ).length;
  const waitingClient = tasks.filter((task) => task.statusType === TaskStatusType.ClientReview).length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  const items = [
    { label: mineOnly ? 'Task của tôi' : 'Tổng task', value: tasks.length, hint: `${tasks.length - done} đang xử lý`, icon: ListChecks, iconTone: 'bg-accent text-primary' },
    { label: 'Chờ tiếp nhận', value: pending, hint: 'Chưa ai nhận việc', icon: Inbox, iconTone: 'bg-highlight text-highlight-foreground' },
    { label: 'Chờ khách duyệt', value: waitingClient, hint: 'Đang ở phía khách', icon: Hourglass, iconTone: 'bg-status-client-review/10 text-status-client-review' },
    { label: 'Quá hạn', value: overdue, hint: 'Cần theo dõi', icon: AlertTriangle, iconTone: 'bg-danger/10 text-danger', alert: overdue > 0 },
  ];

  return (
    <section aria-label="Tiến độ đợt" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-card">
          <span className={cn('hidden size-10 shrink-0 place-items-center rounded-xl sm:grid', item.iconTone)}>
            <item.icon className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-muted-foreground">{item.label}</p>
            <p className={cn('text-2xl font-extrabold tracking-tight tabular-nums', item.alert && 'text-danger')}>{item.value}</p>
            <p className="hidden truncate text-xs text-muted-foreground sm:block">{item.hint}</p>
          </div>
        </div>
      ))}
      <div className="col-span-2 rounded-2xl border bg-card p-4 shadow-card lg:col-span-1">
        <div className="flex items-baseline justify-between">
          <p className="text-xs font-medium text-muted-foreground">Hoàn thành</p>
          <p className="text-2xl font-extrabold tracking-tight text-primary tabular-nums">{progress}%</p>
        </div>
        <Progress value={progress} className="mt-3 h-2" aria-label={`Hoàn thành ${progress}%`} />
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">{done} / {tasks.length} task</p>
      </div>
    </section>
  );
}
