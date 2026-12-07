'use client';

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { KanbanSquare, Plus } from 'lucide-react';
import { acceptTask } from '@/features/tasks/api/tasks-api';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody } from '@/components/app/page-header';
import { CyclePanel } from './cycle-panel';
import { ProjectDocuments } from './project-documents';
import { ProjectZaloGroup } from '@/features/zalo/components/project-zalo-group';
import { ProjectHeader } from './project-header';
import { ProjectStats } from './project-stats';
import { TaskBoard } from './task-board';
import { TaskCalendar } from './task-calendar';
import { taskEvents } from '@/features/tasks/lib/calendar-grid';
import { TaskPanel, useTaskPanel } from './task-panel';
import { CalendarFilter, TaskToolbar, ViewMode } from './task-toolbar';
import { useProjectDetail } from './use-project-detail';

/** Trang chi tiết dự án: đợt, số liệu, Kanban/Lịch, panel task */
export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const detail = useProjectDetail(projectId);
  const router = useRouter();
  const searchParams = useSearchParams();
  const taskParam = searchParams.get('task');
  /** Mở thẳng 1 đợt (VD từ "Cần bạn xử lý" → chốt KPI đợt đã nghiệm thu) */
  const cycleParam = searchParams.get('cycle');
  const { project, team, visibleTasks, taskMembers, canManageTasks, canMutateTasks, selectedCycle } = detail;

  // ----- Trạng thái giao diện -----
  const [view, setView] = useState<ViewMode>('board');
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [calendarFilter, setCalendarFilter] = useState<CalendarFilter>('all');
  const taskPanel = useTaskPanel(detail);

  const filteredTasks = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('vi');
    const owner = canManageTasks ? ownerFilter : 'all';
    return visibleTasks.filter(
      (task) => task.title.toLocaleLowerCase('vi').includes(keyword) && (owner === 'all' || task.ownerId === owner),
    );
  }, [canManageTasks, ownerFilter, search, visibleTasks]);

  // Mở task từ link (?task=<id>) – dùng cho Việc của tôi, Thông báo
  useEffect(() => {
    if (!taskParam || detail.loading) return;
    if (visibleTasks.some((task) => task._id === taskParam)) taskPanel.openTask(taskParam);
    router.replace(`/projects/${projectId}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.loading, projectId, router, taskParam, visibleTasks]);

  useEffect(() => {
    if (!cycleParam || detail.loading) return;
    if (detail.cycles.some((cycle) => cycle._id === cycleParam)) detail.setSelectedCycleId(cycleParam);
    router.replace(`/projects/${projectId}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cycleParam, detail.loading, projectId, router]);

  function selectCycle(cycleId: string) {
    taskPanel.close();
    detail.setSelectedCycleId(cycleId);
  }

  // ----- Hiển thị -----
  if (detail.loading) return <DetailSkeleton />;

  if (detail.pageError || !project) {
    return (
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
    );
  }

  const canCreate = canManageTasks && canMutateTasks;

  return (
      <PageBody wide className="gap-5">
      <ProjectHeader
        project={project}
        team={team}
        actions={canCreate ? <Button size="lg" onClick={() => taskPanel.openCreate()}><Plus />Tạo task</Button> : null}
      />
      <CyclePanel detail={detail} projectId={projectId} onSelectCycle={selectCycle} />
      <ProjectDocuments projectId={projectId} detail={detail} />
      <ProjectZaloGroup projectId={projectId} canManage={detail.isAdmin || detail.isProjectLeader} />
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
          onOpenTask={taskPanel.openTask}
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
          action={canCreate ? <Button onClick={() => taskPanel.openCreate()}><Plus />Tạo task</Button> : null}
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
          onOpenTask={taskPanel.openTask}
          onAccept={(task) => void detail.runTaskAction(task._id, () => acceptTask(task._id), 'Đã tiếp nhận task')}
        />
      )}

      <TaskPanel detail={detail} state={taskPanel} />
      </PageBody>
  );
}

function DetailSkeleton() {
  return (
      <PageBody wide>
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-20 w-full" />
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-80 w-72 shrink-0" />)}
        </div>
      </PageBody>
  );
}
