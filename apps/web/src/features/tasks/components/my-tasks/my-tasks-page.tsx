'use client';

import { useMemo, useState } from 'react';
import { AcceptanceStatus, TaskStatusType } from '@qcc/shared';
import { AlertTriangle, CalendarCheck2, CheckCircle2, Inbox, ListTodo, RotateCcw } from 'lucide-react';
import { StatTile } from '@/components/app/stat-tile';
import { useAuth } from '@/features/auth/auth-provider';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader, SectionTitle } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { MyTaskRow } from './my-task-row';
import { TaskNoteDialog } from './task-note-dialog';
import { DueGroup, dueGroup, useMyTasks } from './use-my-tasks';

type Filter = 'open' | 'pending' | 'done' | 'all';

/**
 * Nhóm theo hạn. Quá hạn / Hôm nay nằm trong khung màu nổi bật (việc phải làm ngay),
 * Sắp tới / Chưa có hạn / Đã xong để chìm hơn.
 */
const GROUPS: { key: DueGroup; label: string; hint?: string; box?: string; title: string; dot: string }[] = [
  { key: 'overdue', label: 'Quá hạn', hint: 'Xử lý trước tiên hoặc xin dời deadline', box: 'border-red-200 bg-red-50/70', title: 'text-danger', dot: 'bg-danger' },
  { key: 'today', label: 'Hôm nay', hint: 'Cần hoàn thành trong hôm nay', box: 'border-amber-300 bg-amber-50 shadow-card', title: 'text-amber-700', dot: 'bg-amber-500' },
  { key: 'upcoming', label: 'Sắp tới', title: 'text-muted-foreground', dot: 'bg-primary/60' },
  { key: 'no-date', label: 'Chưa có hạn', title: 'text-muted-foreground', dot: 'bg-slate-400' },
  { key: 'done', label: 'Đã hoàn thành', title: 'text-muted-foreground', dot: 'bg-success' },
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


  return (
    <>
      <PageBody>
        <PageHeader eyebrow="Không gian của bạn" title="Việc của tôi" />

        {/* Băng chào mừng: biết ngay hôm nay cần làm gì */}
        <section className="relative overflow-hidden rounded-3xl bg-primary p-6 text-white shadow-primary md:p-7">
          <div className="relative flex flex-wrap items-center justify-between gap-5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white/80 first-letter:uppercase">{today}</p>
              <p className="mt-1 text-2xl font-extrabold tracking-tight md:text-3xl">
                {greeting()}{firstName ? `, ${firstName}` : ''} 👋
              </p>
              <p className="mt-1.5 text-sm text-white/85">
                {state.loading
                  ? 'Đang tải công việc…'
                  : counts.open
                    ? `Bạn có ${counts.open} việc đang mở${counts.overdue ? ` – ${counts.overdue} việc quá hạn cần xử lý trước` : ''}.`
                    : 'Bạn không có việc nào đang mở. Nghỉ ngơi chút nhé!'}
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
              <span className="grid size-12 place-items-center rounded-xl bg-highlight text-2xl font-extrabold text-highlight-foreground tabular-nums">
                {state.loading ? '–' : counts.open}
              </span>
              <span className="text-sm leading-tight font-semibold">việc<br />đang mở</span>
            </div>
          </div>
        </section>

        <section aria-label="Tóm tắt" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Quá hạn" value={state.loading ? '–' : counts.overdue} icon={AlertTriangle} tone="red" onClick={() => setFilter('open')} />
          <StatTile label="Hạn hôm nay" value={state.loading ? '–' : counts.today} icon={CalendarCheck2} tone="amber" onClick={() => setFilter('open')} />
          <StatTile label="Chờ tiếp nhận" value={state.loading ? '–' : counts.pending} icon={Inbox} tone="indigo" onClick={() => setFilter('pending')} />
          <StatTile label="Bị trả về sửa" value={state.loading ? '–' : counts.revision} icon={RotateCcw} tone="pink" onClick={() => setFilter('open')} />
        </section>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)} className="min-w-0 flex-1">
            <TabsList variant="line">
              <TabsTrigger value="open">Đang mở <Num value={counts.open} /></TabsTrigger>
              <TabsTrigger value="pending">Chờ tiếp nhận <Num value={counts.pending} /></TabsTrigger>
              <TabsTrigger value="done">Đã xong <Num value={counts.done} /></TabsTrigger>
              <TabsTrigger value="all">Tất cả</TabsTrigger>
            </TabsList>
          </Tabs>
          {projectIds.length > 1 ? (
            <Select value={project} onValueChange={setProject}>
              <SelectTrigger className="h-10 w-full sm:w-60" aria-label="Lọc theo dự án"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Mọi dự án</SelectItem>
                {projectIds.map((id) => <SelectItem key={id} value={id}>{state.projectName(id)}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : null}
        </div>

        {/* Bài người khác nộp, chờ tôi duyệt */}
        {!state.loading && state.toReview.length ? (
          <section aria-label="Chờ bạn duyệt">
            <SectionTitle count={state.toReview.length} tone="text-status-internal-review">
              <span className="size-2 rounded-full bg-status-internal-review" />
              Chờ bạn duyệt
            </SectionTitle>
            <ul className="flex flex-col gap-2.5">
              {state.toReview.map((task) => (
                <MyTaskRow
                  key={task._id}
                  task={task}
                  projectName={state.projectName(task.projectId)}
                  busy={false}
                  onAccept={() => undefined}
                  onDecline={() => undefined}
                  onSubmit={() => undefined}
                />
              ))}
            </ul>
          </section>
        ) : null}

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
                <section key={group.key} aria-label={group.label} className={cn(group.box && 'rounded-2xl border p-3 sm:p-4', group.box)}>
                  {group.box ? (
                    <header className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1">
                      <h2 className={cn('flex items-center gap-2 text-base font-extrabold tracking-tight', group.title)}>
                        <span className={cn('size-2.5 rounded-full', group.dot, group.key === 'today' && 'animate-pulse')} />
                        {group.label}
                        <span className={cn('rounded-full px-2 text-xs font-bold text-white tabular-nums', group.key === 'overdue' ? 'bg-danger' : 'bg-amber-500')}>{items.length}</span>
                      </h2>
                      <p className="text-xs text-muted-foreground">{group.hint}</p>
                    </header>
                  ) : (
                    <SectionTitle count={items.length} tone={group.title}>
                      <span className={cn('size-2 rounded-full', group.dot)} />
                      {group.label}
                    </SectionTitle>
                  )}
                  <ul className="flex flex-col gap-2.5">
                    {items.map((task) => (
                      <MyTaskRow
                        key={task._id}
                        task={task}
                        projectName={state.projectName(task.projectId)}
                        busy={state.busyId === task._id}
                        onAccept={() => void state.accept(task)}
                        onDecline={() => setDialog({ mode: 'decline', task })}
                        onSubmit={() => setDialog({ mode: 'submit', task })}
                        onReschedule={(dueDate, reason) => state.reschedule(task, dueDate, reason)}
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
  return value ? <span className="rounded-md bg-muted px-1.5 text-[11px] font-bold text-muted-foreground tabular-nums">{value}</span> : null;
}
