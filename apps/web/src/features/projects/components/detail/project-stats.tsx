import { AcceptanceStatus, TaskStatusType } from '@qcc/shared';
import { AlertTriangle, Hourglass, Inbox, ListChecks } from 'lucide-react';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { isOverdue } from '@/features/tasks/components/task-status';
import { StatTile } from '@/components/app/stat-tile';
import { Progress } from '@/components/ui/progress';

/** Số liệu nhanh của đợt đang xem: mỗi chỉ số 1 ô màu theo ý nghĩa */
export function ProjectStats({ tasks, mineOnly }: { tasks: ApiTask[]; mineOnly: boolean }) {
  const done = tasks.filter((task) => task.statusType === TaskStatusType.Done).length;
  const overdue = tasks.filter(isOverdue).length;
  const pending = tasks.filter(
    (task) => task.acceptance.status === AcceptanceStatus.Pending && task.statusType !== TaskStatusType.Done,
  ).length;
  const waitingClient = tasks.filter((task) => task.statusType === TaskStatusType.ClientReview).length;
  const progress = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  return (
    <section aria-label="Tiến độ đợt" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <StatTile label={mineOnly ? 'Task của tôi' : 'Tổng task'} value={tasks.length} hint={`${tasks.length - done} đang xử lý`} icon={ListChecks} tone="indigo" muteWhenZero={false} />
      <StatTile label="Chờ tiếp nhận" value={pending} hint="Chưa ai nhận việc" icon={Inbox} tone="lime" />
      <StatTile label="Chờ khách duyệt" value={waitingClient} hint="Đang ở phía khách" icon={Hourglass} tone="violet" />
      <StatTile label="Quá hạn" value={overdue} hint="Cần theo dõi" icon={AlertTriangle} tone="red" />
      <div className="col-span-2 rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-lime-50 p-4 lg:col-span-1">
        <div className="flex items-baseline justify-between">
          <p className="text-xs font-semibold text-foreground/70">Hoàn thành</p>
          <p className="text-2xl font-extrabold tracking-tight text-emerald-600 tabular-nums">{progress}%</p>
        </div>
        <Progress value={progress} className="mt-3 h-2 bg-white [&>[data-slot=progress-indicator]]:bg-gradient-to-r [&>[data-slot=progress-indicator]]:from-emerald-500 [&>[data-slot=progress-indicator]]:to-lime-400" aria-label={`Hoàn thành ${progress}%`} />
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">{done} / {tasks.length} task</p>
      </div>
    </section>
  );
}
