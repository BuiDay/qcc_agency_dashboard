'use client';

import { useMemo, useState } from 'react';
import { AcceptanceStatus, TaskStatusType } from '@qcc/shared';
import { AlertTriangle, CalendarCheck2, CheckCircle2, Inbox, ListTodo, RotateCcw } from 'lucide-react';
import { useAuth } from '@/features/auth/auth-provider';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageTopbar } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { MyTaskRow } from './my-task-row';
import { TaskNoteDialog } from './task-note-dialog';
import { DueGroup, dueGroup, useMyTasks } from './use-my-tasks';

type Filter = 'open' | 'pending' | 'done' | 'all';

const GROUPS: { key: DueGroup; label: string }[] = [
  { key: 'overdue', label: 'Quá hạn' },
  { key: 'today', label: 'Hôm nay' },
  { key: 'upcoming', label: 'Sắp tới' },
  { key: 'no-date', label: 'Chưa có hạn' },
  { key: 'done', label: 'Đã hoàn thành' },
];

function greeting() {
  const hour = new Date().getHours();
  return hour < 11 ? 'Chào buổi sáng' : hour < 14 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}

export function MyTasksPage() {
  const { user } = useAuth();
  const state = useMyTasks();
  const { tasks, counts } = state;
  const [filter, setFilter] = useState<Filter>('open');
  const [project, setProject] = useState('all');
  const [dialog, setDialog] = useState<{ mode: 'decline' | 'submit'; task: ApiTask } | null>(null);

  const projectIds = useMemo(() => [...new Set(tasks.map((task) => task.projectId))], [tasks]);
  const shown = tasks.filter((task) => {
    if (project !== 'all' && task.projectId !== project) return false;
    if (filter === 'open') return task.statusType !== TaskStatusType.Done;
    if (filter === 'pending') return task.statusType !== TaskStatusType.Done && task.acceptance.status === AcceptanceStatus.Pending;
    if (filter === 'done') return task.statusType === TaskStatusType.Done;
    return true;
  });
  const firstName = user?.name.trim().split(/\s+/).at(-1) ?? '';
  const today = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  const stats = [
    { label: 'Quá hạn', value: counts.overdue, icon: AlertTriangle, tone: 'text-danger', onClick: () => setFilter('open') },
    { label: 'Hạn hôm nay', value: counts.today, icon: CalendarCheck2, tone: 'text-warning', onClick: () => setFilter('open') },
    { label: 'Chờ tiếp nhận', value: counts.pending, icon: Inbox, tone: 'text-primary', onClick: () => setFilter('pending') },
    { label: 'Bị trả về sửa', value: counts.revision, icon: RotateCcw, tone: 'text-status-revision', onClick: () => setFilter('open') },
  ];

  return (
    <>
      <PageTopbar crumbs={[{ label: 'Việc của tôi' }]} />
      <PageBody>
        <div>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{today}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {greeting()}{firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {state.loading
              ? 'Đang tải công việc…'
              : counts.open
                ? `Bạn có ${counts.open} việc đang mở${counts.overdue ? `, ${counts.overdue} việc đã quá hạn` : ''}.`
                : 'Bạn không có việc nào đang mở.'}
          </p>
        </div>

        <section aria-label="Tóm tắt" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((stat) => (
            <button
              key={stat.label}
              type="button"
              onClick={stat.onClick}
              className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left transition hover:border-foreground/20 hover:shadow-xs"
            >
              <span className={cn('grid size-9 place-items-center rounded-lg bg-muted', stat.tone)}>
                <stat.icon className="size-4" />
              </span>
              <span>
                <span className={cn('block text-xl font-semibold tabular-nums', stat.value > 0 && stat.tone)}>
                  {state.loading ? '–' : stat.value}
                </span>
                <span className="text-xs text-muted-foreground">{stat.label}</span>
              </span>
            </button>
          ))}
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
            <TabsList>
              <TabsTrigger value="open">Đang mở <Num value={counts.open} /></TabsTrigger>
              <TabsTrigger value="pending">Chờ tiếp nhận <Num value={counts.pending} /></TabsTrigger>
              <TabsTrigger value="done">Đã xong <Num value={counts.done} /></TabsTrigger>
              <TabsTrigger value="all">Tất cả</TabsTrigger>
            </TabsList>
          </Tabs>
          {projectIds.length > 1 ? (
            <Select value={project} onValueChange={setProject}>
              <SelectTrigger className="h-9 w-56" aria-label="Lọc theo dự án"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Mọi dự án</SelectItem>
                {projectIds.map((id) => <SelectItem key={id} value={id}>{state.projectName(id)}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : null}
        </div>

        {state.loading ? (
          <div className="space-y-2">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-16 w-full" />)}</div>
        ) : state.error ? (
          <EmptyState icon={ListTodo} title="Không tải được công việc" description={state.error} action={<Button variant="outline" onClick={() => void state.load()}>Thử lại</Button>} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={filter === 'done' ? ListTodo : CheckCircle2}
            title={filter === 'done' ? 'Chưa có việc hoàn thành' : filter === 'pending' ? 'Không có việc chờ tiếp nhận' : 'Không còn việc đang mở'}
            description={filter === 'open' ? 'Việc mới sẽ hiện ở đây khi Leader giao cho bạn.' : undefined}
          />
        ) : (
          <div className="space-y-5">
            {GROUPS.map((group) => {
              const items = shown.filter((task) => dueGroup(task) === group.key);
              if (!items.length) return null;
              return (
                <section key={group.key} aria-label={group.label}>
                  <h2 className={cn('mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase', group.key === 'overdue' && 'text-danger')}>
                    {group.label}
                    <span className="font-normal tabular-nums">{items.length}</span>
                  </h2>
                  <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                    {items.map((task) => (
                      <MyTaskRow
                        key={task._id}
                        task={task}
                        projectName={state.projectName(task.projectId)}
                        busy={state.busyId === task._id}
                        onAccept={() => void state.accept(task)}
                        onDecline={() => setDialog({ mode: 'decline', task })}
                        onSubmit={() => setDialog({ mode: 'submit', task })}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </PageBody>

      {dialog ? (
        <TaskNoteDialog
          mode={dialog.mode}
          taskTitle={dialog.task.title}
          busy={state.busyId === dialog.task._id}
          onClose={() => setDialog(null)}
          onConfirm={(note) => (dialog.mode === 'decline' ? state.decline(dialog.task, note) : state.submit(dialog.task, note))}
        />
      ) : null}
    </>
  );
}

function Num({ value }: { value: number }) {
  return value ? <span className="text-xs text-muted-foreground tabular-nums">{value}</span> : null;
}
