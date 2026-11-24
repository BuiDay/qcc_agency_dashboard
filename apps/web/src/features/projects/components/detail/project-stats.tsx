import { AcceptanceStatus, TaskStatusType } from '@qcc/shared';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { isOverdue } from '@/features/tasks/components/task-status';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

/** 4 số liệu nhanh của đợt đang xem */
export function ProjectStats({ tasks, mineOnly }: { tasks: ApiTask[]; mineOnly: boolean }) {
  const done = tasks.filter((task) => task.statusType === TaskStatusType.Done).length;
  const overdue = tasks.filter(isOverdue).length;
  const pending = tasks.filter(
    (task) => task.acceptance.status === AcceptanceStatus.Pending && task.statusType !== TaskStatusType.Done,
  ).length;
  const waitingClient = tasks.filter((task) => task.statusType === TaskStatusType.ClientReview).length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  const items = [
    { label: mineOnly ? 'Task của tôi' : 'Tổng task', value: tasks.length, hint: `${tasks.length - done} đang xử lý` },
    { label: 'Chờ tiếp nhận', value: pending, hint: 'Chưa ai nhận việc' },
    { label: 'Chờ khách duyệt', value: waitingClient, hint: 'Đang ở phía khách' },
    { label: 'Quá hạn', value: overdue, hint: 'Cần theo dõi', alert: overdue > 0 },
  ];

  return (
    <section aria-label="Tiến độ đợt" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="bg-card px-3 py-2 sm:px-4 sm:py-3">
          <p className="text-xs text-muted-foreground">{item.label}</p>
          <p className={cn('mt-0.5 text-lg font-semibold tabular-nums sm:mt-1 sm:text-xl', item.alert && 'text-danger')}>{item.value}</p>
          <p className="hidden text-xs text-muted-foreground sm:block">{item.hint}</p>
        </div>
      ))}
      <div className="col-span-2 bg-card px-3 py-2 sm:px-4 sm:py-3 lg:col-span-1">
        <div className="flex items-baseline justify-between">
          <p className="text-xs text-muted-foreground">Hoàn thành</p>
          <p className="text-xl font-semibold tabular-nums">{progress}%</p>
        </div>
        <Progress value={progress} className="mt-2 h-1.5" aria-label={`Hoàn thành ${progress}%`} />
        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
          {done} / {tasks.length} task
        </p>
      </div>
    </section>
  );
}
