'use client';

// Khung chi tiết task bên phải (xem / sửa / tạo task tiếp theo) – dùng chung cho trang dự án và Lịch tổng.
import { useEffect, useState } from 'react';
import { ApiTask, getTask } from '@/features/tasks/api/tasks-api';
import { Button } from '@/components/ui/button';
import { toDateKey, toDateTimeInput } from '@/lib/dates';
import { TaskDetail } from './task-detail';
import { TaskForm } from './task-form';
import { PanelMode, TaskSheet } from './task-sheet';
import { EMPTY_DRAFT, ProjectDetail, TaskDraft } from './use-project-detail';

/** Trạng thái + thao tác của khung task (mở, sửa, tạo, lưu) */
export function useTaskPanel(detail: ProjectDetail) {
  const { tasks, visibleTasks, taskMembers, canManageTasks } = detail;
  const [panel, setPanel] = useState<PanelMode | null>(null);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [formDraft, setFormDraft] = useState<TaskDraft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [linkedTasks, setLinkedTasks] = useState<Record<string, ApiTask>>({});

  const activeTask = visibleTasks.find((task) => task._id === activeTaskId) ?? null;
  const nextTasks = activeTask ? visibleTasks.filter((task) => task.previousTaskId === activeTask._id) : [];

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
      contentType: task.contentType ?? '',
      previousTaskId: task.previousTaskId ?? '',
      links: '',
      reviewerId: task.reviewerId ?? '',
    });
    setPanel('edit');
  }
  function close() {
    setPanel(null);
    setActiveTaskId(null);
  }

  async function submitForm(draft: TaskDraft) {
    setSaving(true);
    const saved = await detail.saveTask(draft, panel === 'edit' ? activeTask : null);
    setSaving(false);
    if (!saved) return;
    // Người tạo không thấy task (giao cho người khác, không phải Leader) → đóng panel
    if (canManageTasks || saved.ownerId === detail.currentUserId) openTask(saved);
    else close();
  }

  return {
    panel, setPanel, activeTaskId, activeTask, nextTasks, formDraft, saving, linkedTaskTitle,
    openTask, openCreate, openEdit, close, submitForm,
  };
}

export type TaskPanelState = ReturnType<typeof useTaskPanel>;

/** Sheet bên phải (máy tính) / toàn màn hình (điện thoại): form tạo/sửa hoặc chi tiết task */
export function TaskPanel({ detail, state, onClose }: { detail: ProjectDetail; state: TaskPanelState; onClose?: () => void }) {
  const { panel, activeTask, activeTaskId, formDraft, saving } = state;
  const close = () => {
    state.close();
    onClose?.();
  };
  return (
    <TaskSheet mode={panel} projectName={detail.project?.name ?? ''} locked={saving} onClose={close}>
      {panel === 'create' || panel === 'edit' ? (
        <TaskForm
          key={`${panel}-${activeTaskId ?? ''}-${formDraft.previousTaskId}`}
          mode={panel}
          initial={formDraft}
          members={detail.taskMembers}
          cycle={detail.activeCycle}
          saving={saving}
          dueDateLock={panel === 'edit' && activeTask ? detail.dueDateLock(activeTask) : null}
          linkedTaskTitle={state.linkedTaskTitle}
          uploadTarget={panel === 'edit' && activeTaskId ? { taskId: activeTaskId } : { projectId: detail.project?._id ?? '' }}
          onSubmit={(draft) => void state.submitForm(draft)}
          onCancel={() => (panel === 'edit' ? state.setPanel('detail') : close())}
        />
      ) : activeTask ? (
        <TaskDetail
          task={activeTask}
          detail={detail}
          nextTasks={state.nextTasks}
          linkedTaskTitle={state.linkedTaskTitle}
          canOpenTask={(id) => detail.visibleTasks.some((task) => task._id === id)}
          onOpenTask={state.openTask}
          onEdit={() => state.openEdit(activeTask)}
          onCreateNext={() => state.openCreate(activeTask)}
          onArchived={close}
        />
      ) : panel === 'detail' ? (
        <div className="grid flex-1 place-items-center gap-3 p-6 text-center text-sm text-muted-foreground">
          <p>{detail.taskError ? `Không tải được task: ${detail.taskError}` : detail.loading ? 'Đang tải task…' : 'Không tìm thấy task trong đợt đang xem.'}</p>
          <Button variant="outline" size="sm" onClick={() => void detail.load()}>Tải lại</Button>
        </div>
      ) : null}
    </TaskSheet>
  );
}
