'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { KanbanSquare, Plus } from 'lucide-react';
import { acceptTask, ApiTask, getTask } from '@/features/tasks/api/tasks-api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageTopbar } from '@/components/app/page-header';
import { toDateKey, toDateTimeInput } from '@/lib/dates';
import { CyclePanel } from './cycle-panel';
import { ProjectHeader } from './project-header';
import { ProjectStats } from './project-stats';
import { TaskBoard } from './task-board';
import { TaskCalendar, taskEvents } from './task-calendar';
import { TaskDetail } from './task-detail';
import { TaskForm } from './task-form';
import { PanelMode, TaskSheet } from './task-sheet';
import { CalendarFilter, TaskToolbar, ViewMode } from './task-toolbar';
import { EMPTY_DRAFT, TaskDraft, useProjectDetail } from './use-project-detail';

/** Trang chi tiết dự án: đợt, số liệu, Kanban/Lịch, panel task */
export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const detail = useProjectDetail(projectId);
  const router = useRouter();
  const taskParam = useSearchParams().get('task');
  const { project, team, tasks, visibleTasks, taskMembers, canManageTasks, canMutateTasks, selectedCycle } = detail;

  // ----- Trạng thái giao diện -----
  const [view, setView] = useState<ViewMode>('board');
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [calendarFilter, setCalendarFilter] = useState<CalendarFilter>('all');
  const [panel, setPanel] = useState<PanelMode | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [formDraft, setFormDraft] = useState<TaskDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [linkedTasks, setLinkedTasks] = useState<Record<string, ApiTask>>({});

  const activeTask = visibleTasks.find((task) => task._id === activeTaskId) ?? null;
  const nextTasks = activeTask ? visibleTasks.filter((task) => task.previousTaskId === activeTask._id) : [];

  const filteredTasks = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('vi');
    const owner = canManageTasks ? ownerFilter : 'all';
    return visibleTasks.filter(
      (task) => task.title.toLocaleLowerCase('vi').includes(keyword) && (owner === 'all' || task.ownerId === owner),
    );
  }, [canManageTasks, ownerFilter, search, visibleTasks]);

  // Task trước (Brief…) có thể thuộc đợt khác → tải riêng để hiện tên
  const missingLinkedId = [activeTask?.previousTaskId, panel === 'create' ? formDraft.previousTaskId : '']
    .find((id): id is string => Boolean(id) && !tasks.some((task) => task._id === id) && !linkedTasks[id as string]);
  useEffect(() => {
    if (!missingLinkedId) return;
    getTask(missingLinkedId)
      .then((task) => setLinkedTasks((current) => ({ ...current, [task._id]: task })))
      .catch(() => undefined);
  }, [missingLinkedId]);
  const linkedTaskTitle = (taskId: string) =>
    tasks.find((task) => task._id === taskId)?.title ?? linkedTasks[taskId]?.title ?? 'Task trước';

  // Mở task từ link (?task=<id>) – dùng cho Việc của tôi, Thông báo
  useEffect(() => {
    if (!taskParam || detail.loading) return;
    if (visibleTasks.some((task) => task._id === taskParam)) {
      setActiveTaskId(taskParam);
      setPanel('detail');
    }
    router.replace(`/projects/${projectId}`, { scroll: false });
  }, [detail.loading, projectId, router, taskParam, visibleTasks]);

  // ----- Panel -----
  const firstActiveMember = (exclude?: string) =>
    taskMembers.find((person) => person.active && person.userId !== exclude)?.userId ?? '';

  function openTask(task: ApiTask | string) {
    setActiveTaskId(typeof task === 'string' ? task : task._id);
    setPanel('detail');
  }
  function openCreate(from?: ApiTask) {
    setFormDraft(
      from
        ? { ...EMPTY_DRAFT, title: from.title, description: from.description, ownerId: firstActiveMember(from.ownerId), previousTaskId: from._id }
        : { ...EMPTY_DRAFT, ownerId: firstActiveMember() },
    );
    if (!from) setActiveTaskId(null);
    setPanel('create');
  }
  function openEdit(task: ApiTask) {
    setFormDraft({
      title: task.title,
      description: task.description,
      ownerId: task.ownerId,
      collaboratorIds: task.collaboratorIds ?? [],
      dueDate: toDateKey(task.dueDate),
      taskType: task.taskType ?? EMPTY_DRAFT.taskType,
      airAt: toDateTimeInput(task.airAt),
      previousTaskId: task.previousTaskId ?? '',
    });
    setPanel('edit');
  }
  function closePanel() {
    setPanel(null);
    setActiveTaskId(null);
  }
  function selectCycle(cycleId: string) {
    closePanel();
    detail.setSelectedCycleId(cycleId);
  }

  async function submitForm(draft: TaskDraft) {
    setSaving(true);
    const saved = await detail.saveTask(draft, panel === 'edit' ? activeTask : null);
    setSaving(false);
    if (!saved) return;
    // Người tạo không thấy task (giao cho người khác, không phải Leader) → đóng panel
    if (canManageTasks || saved.ownerId === detail.currentUserId) openTask(saved);
    else closePanel();
  }

  // ----- Hiển thị -----
  if (detail.loading) return <DetailSkeleton />;

  if (detail.pageError || !project) {
    return (
      <>
        <PageTopbar crumbs={[{ label: 'Dự án', href: '/projects' }, { label: 'Không mở được' }]} />
        <PageBody>
          <EmptyState
            icon={KanbanSquare}
            title="Không thể mở dự án"
            description={detail.pageError || 'Dự án không còn khả dụng.'}
            action={
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => void detail.load()}>Thử lại</Button>
                <Button variant="ghost" asChild><Link href="/projects">Về danh sách dự án</Link></Button>
              </div>
            }
          />
        </PageBody>
      </>
    );
  }

  const canCreate = canManageTasks && canMutateTasks;

  return (
    <>
      <PageTopbar
        crumbs={[{ label: 'Dự án', href: '/projects' }, { label: project.name }]}
        actions={canCreate ? <Button size="sm" onClick={() => openCreate()}><Plus />Tạo task</Button> : null}
      />
      <PageBody className="gap-4">
      <ProjectHeader project={project} team={team} />
      <CyclePanel detail={detail} projectId={projectId} onSelectCycle={selectCycle} />
      {selectedCycle ? <ProjectStats tasks={visibleTasks} mineOnly={!canManageTasks} /> : null}

      <TaskToolbar
        view={view}
        onViewChange={setView}
        search={search}
        onSearchChange={setSearch}
        owners={canManageTasks ? taskMembers : undefined}
        ownerFilter={ownerFilter}
        onOwnerFilterChange={setOwnerFilter}
        calendarFilter={calendarFilter}
        onCalendarFilterChange={setCalendarFilter}
      />

      {detail.taskError ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm">
          <span>Không tải được task: {detail.taskError}</span>
          <Button variant="outline" size="sm" onClick={() => void detail.load()}>Tải lại</Button>
        </div>
      ) : null}

      {view === 'calendar' ? (
        <TaskCalendar
          cycle={selectedCycle}
          tasks={filteredTasks}
          hasAnyEvents={taskEvents(visibleTasks, calendarFilter).length > 0}
          filter={calendarFilter}
          memberName={detail.memberName}
          onOpenTask={openTask}
        />
      ) : visibleTasks.length === 0 && !detail.taskError ? (
        <EmptyState
          icon={KanbanSquare}
          title={!canManageTasks ? 'Chưa có task được giao cho bạn' : selectedCycle ? `Chưa có task trong ${selectedCycle.name}` : 'Dự án chưa có đợt'}
          description={
            !canManageTasks
              ? 'Task sẽ hiện ở đây khi Leader giao cho bạn.'
              : selectedCycle
                ? 'Tạo task đầu tiên để phân công và theo dõi tiến độ.'
                : 'Tạo đợt dự án trước khi thêm task.'
          }
          action={canCreate ? <Button onClick={() => openCreate()}><Plus />Tạo task</Button> : null}
        />
      ) : filteredTasks.length === 0 && visibleTasks.length > 0 ? (
        <EmptyState
          icon={KanbanSquare}
          title="Không tìm thấy task phù hợp"
          description="Thử từ khoá hoặc người phụ trách khác."
          action={<Button variant="outline" onClick={() => { setSearch(''); setOwnerFilter('all'); }}>Xoá bộ lọc</Button>}
        />
      ) : (
        <TaskBoard
          detail={detail}
          tasks={filteredTasks}
          onOpenTask={openTask}
          onAccept={(task) => void detail.runTaskAction(task._id, () => acceptTask(task._id), 'Đã tiếp nhận task')}
        />
      )}

      <TaskSheet mode={panel} projectName={project.name} locked={saving} onClose={closePanel}>
        {panel === 'create' || panel === 'edit' ? (
          <TaskForm
            key={`${panel}-${activeTaskId ?? ''}-${formDraft.previousTaskId}`}
            mode={panel}
            initial={formDraft}
            members={taskMembers}
            cycle={detail.activeCycle}
            saving={saving}
            linkedTaskTitle={linkedTaskTitle}
            onSubmit={(draft) => void submitForm(draft)}
            onCancel={() => (panel === 'edit' ? setPanel('detail') : closePanel())}
          />
        ) : activeTask ? (
          <TaskDetail
            task={activeTask}
            detail={detail}
            nextTasks={nextTasks}
            linkedTaskTitle={linkedTaskTitle}
            canOpenTask={(id) => visibleTasks.some((task) => task._id === id)}
            onOpenTask={openTask}
            onEdit={() => openEdit(activeTask)}
            onCreateNext={() => openCreate(activeTask)}
            onArchived={closePanel}
          />
        ) : panel === 'detail' ? (
          <div className="grid flex-1 place-items-center gap-3 p-6 text-center text-sm text-muted-foreground">
            <p>{detail.taskError ? `Không tải được task: ${detail.taskError}` : 'Đang tải task…'}</p>
            <Button variant="outline" size="sm" onClick={() => void detail.load()}>Tải lại</Button>
          </div>
        ) : null}
      </TaskSheet>
      </PageBody>
    </>
  );
}

function DetailSkeleton() {
  return (
    <>
      <PageTopbar crumbs={[{ label: 'Dự án', href: '/projects' }, { label: 'Đang tải…' }]} />
      <PageBody>
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-20 w-full" />
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-80 w-72 shrink-0" />)}
        </div>
      </PageBody>
    </>
  );
}
