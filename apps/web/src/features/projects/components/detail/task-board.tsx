'use client';

import { DragEvent, useState } from 'react';
import { AcceptanceStatus, STAFF_LOCKED_STATUSES, TASK_STATUS_ORDER, TaskStatusType } from '@qcc/shared';
import { Lock } from 'lucide-react';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { STATUS_STYLES, StatusDot } from '@/features/tasks/components/task-status';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { MovePosition, ProjectDetail } from './use-project-detail';
import { TaskCard } from './task-card';

interface TaskBoardProps {
  detail: ProjectDetail;
  tasks: ApiTask[];
  onOpenTask: (task: ApiTask) => void;
  onAccept: (task: ApiTask) => void;
}

/**
 * Bảng Kanban 6 cột. Máy tính: kéo thả (HTML5). Điện thoại: mỗi lần 1 cột, vuốt ngang,
 * đổi trạng thái qua menu "Chuyển sang" trên thẻ.
 */
export function TaskBoard({ detail, tasks, onOpenTask, onAccept }: TaskBoardProps) {
  const [draggedId, setDraggedId] = useState('');
  const [overStatus, setOverStatus] = useState<TaskStatusType | null>(null);
  const { canManageTasks, canMutateTasks, currentUserId } = detail;

  function endDrag() {
    setDraggedId('');
    setOverStatus(null);
  }

  function draggedTask(event: DragEvent<HTMLElement>) {
    const id = event.dataTransfer.getData('text/plain') || draggedId;
    return tasks.find((task) => task._id === id);
  }

  function dropOnColumn(event: DragEvent<HTMLElement>, status: TaskStatusType) {
    event.preventDefault();
    const task = draggedTask(event);
    if (task) void detail.move(task, status);
    endDrag();
  }

  /** Thả lên thẻ khác: đặt trên/dưới thẻ đó tuỳ vị trí chuột */
  function dropOnCard(event: DragEvent<HTMLElement>, target: ApiTask) {
    event.preventDefault();
    event.stopPropagation();
    const task = draggedTask(event);
    endDrag();
    if (!task || task._id === target._id) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const position: MovePosition =
      event.clientY < bounds.top + bounds.height / 2 ? { beforeTaskId: target._id } : { afterTaskId: target._id };
    void detail.move(task, target.statusType, position);
  }

  return (
    <div
      aria-label="Bảng task theo trạng thái"
      className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:snap-none md:px-0"
    >
      {TASK_STATUS_ORDER.map((status) => {
        const columnTasks = tasks
          .filter((task) => task.statusType === status)
          .sort((a, b) => a.position.localeCompare(b.position));
        const locked = !canManageTasks && STAFF_LOCKED_STATUSES.includes(status);
        return (
          <section
            key={status}
            aria-label={TASK_STATUS_LABELS[status]}
            onDragOver={(event) => {
              event.preventDefault();
              setOverStatus(status);
            }}
            onDragLeave={() => setOverStatus(null)}
            onDrop={(event) => dropOnColumn(event, status)}
            className={cn(
              'relative flex w-[85vw] shrink-0 snap-center flex-col overflow-hidden rounded-2xl border sm:w-[288px]',
              STATUS_STYLES[status].column,
              overStatus === status && draggedId && (locked ? 'ring-2 ring-danger/40' : 'ring-2 ring-primary/40'),
            )}
          >
            <span aria-hidden="true" className={cn('h-1 w-full', STATUS_STYLES[status].bar)} />
            <header className="flex h-12 items-center gap-2 px-3.5">
              <StatusDot status={status} />
              <h2 className={cn('text-[13px] font-bold', STATUS_STYLES[status].text)}>{TASK_STATUS_LABELS[status]}</h2>
              <span className="grid h-5 min-w-5 place-items-center rounded-md bg-card px-1.5 text-[11px] font-bold text-muted-foreground tabular-nums">{columnTasks.length}</span>
              {locked ? (
                <span className="ml-auto text-muted-foreground" title="Chỉ Leader/Admin chuyển task vào cột này">
                  <Lock className="size-3.5" aria-label="Cột chỉ Leader/Admin" />
                </span>
              ) : null}
            </header>
            <div className="flex min-h-24 flex-1 flex-col gap-2.5 px-2.5 pb-2.5">
              {columnTasks.map((task) => {
                const canMove = detail.canMoveTask(task);
                const canAccept =
                  canMutateTasks &&
                  task.acceptance.status === AcceptanceStatus.Pending &&
                  task.statusType !== TaskStatusType.Done &&
                  task.ownerId === currentUserId; // chỉ người được giao mới tiếp nhận
                return (
                  <TaskCard
                    key={task._id}
                    task={task}
                    ownerName={detail.memberName(task.ownerId)}
                    ownerRole={detail.memberRole(task.ownerId)}
                    busy={detail.busyTaskId === task._id}
                    dragging={draggedId === task._id}
                    canMove={canMove}
                    canMoveTo={detail.canMoveToStatus}
                    canAccept={canAccept}
                    onOpen={() => onOpenTask(task)}
                    onMove={(target) => void detail.move(task, target)}
                    onAccept={() => onAccept(task)}
                    onDragStart={(event) => {
                      if (!canMove) return;
                      setDraggedId(task._id);
                      event.dataTransfer.setData('text/plain', task._id);
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={endDrag}
                    onDropOnCard={(event) => dropOnCard(event, task)}
                  />
                );
              })}
              {columnTasks.length === 0 ? (
                <p className="grid flex-1 place-items-center rounded-xl border border-dashed border-foreground/10 py-6 text-xs text-muted-foreground">
                  {locked ? 'Chỉ Leader chuyển vào' : 'Chưa có task'}
                </p>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}
