'use client';

import { useState } from 'react';
import { AcceptanceStatus, CONTENT_TYPE_LABELS, DueDateChangeStatus, TASK_STATUS_ORDER, TaskStatusType, TaskType } from '@qcc/shared';
import { Archive, Link2, Pencil, Plus } from 'lucide-react';
import { markTaskAired, pendingDueDateRequest, rescheduleTask, reviewRescheduleRequest, type ApiTask } from '@/features/tasks/api/tasks-api';
import { TaskAiredPanel } from './task-aired-panel';
import { RescheduleRequestPanel } from '@/features/tasks/components/reschedule-request-panel';
import { DueDateHistory } from '@/features/tasks/components/due-date-history';
import { ReviewRounds } from '@/features/tasks/components/review-rounds';
import { RescheduleButton } from '@/features/tasks/components/reschedule-button';
import {
  ACCEPTANCE_LABELS,
  isOverdue,
  StatusBadge,
  StatusDot,
  TASK_TYPE_LABELS,
  TaskChip,
} from '@/features/tasks/components/task-status';
import { RoleBadge } from '@/components/app/role';
import { TaskAttachments } from '@/features/tasks/components/task-attachments';
import { TaskComments } from '@/features/tasks/components/task-comments';
import { RichTextView } from '@/components/app/rich-text/rich-text-view';
import { TaskZaloDeliveries } from '@/features/zalo/components/task-zalo-deliveries';
import { UserAvatar } from '@/components/app/user-avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { daysSince, formatDate, formatDateTime, toDateKey } from '@/lib/dates';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import type { ProjectDetail } from './use-project-detail';
import { TaskWorkflowPanel } from './task-workflow-panel';

interface TaskDetailProps {
  task: ApiTask;
  detail: ProjectDetail;
  /** Task nối tiếp task này (trong đợt đang xem) */
  nextTasks: ApiTask[];
  linkedTaskTitle: (taskId: string) => string;
  /** Mở task khác trong panel; null nếu task không có trong đợt đang xem */
  onOpenTask: (taskId: string) => void;
  canOpenTask: (taskId: string) => boolean;
  onEdit: () => void;
  onCreateNext: () => void;
  onArchived: () => void;
}

export function TaskDetail(props: TaskDetailProps) {
  const { task, detail } = props;
  const { canManageTasks, canMutateTasks, currentUserId, busyTaskId, selectedCycle } = detail;
  const [confirmArchive, setConfirmArchive] = useState(false);
  const canMove = detail.canMoveTask(task);
  const manage = canManageTasks && canMutateTasks;
  const isPublication = task.taskType === TaskType.Publication;
  const isOwner = task.ownerId === currentUserId;
  // Task của chính mình (kể cả Admin/Leader) hoặc nhân viên: chỉ được XIN dời, người khác duyệt
  const selfRequest = isOwner || !canManageTasks;
  const pendingRequest = pendingDueDateRequest(task);
  const approvedChanges = (task.dueDateHistory ?? []).filter((item) => item.status === DueDateChangeStatus.Approved).length;
  // Dời deadline: người thực hiện (xin, chờ duyệt) sau khi đã nhận, hoặc Leader/Admin (đổi ngay).
  // Task bị báo bận dùng nút trong khung quy trình; đang có yêu cầu chờ duyệt thì xử lý yêu cầu trước.
  const canReschedule =
    canMutateTasks &&
    !pendingRequest &&
    task.statusType !== TaskStatusType.Done &&
    ((isOwner && task.acceptance.status === AcceptanceStatus.Accepted) ||
      (canManageTasks && task.acceptance.status !== AcceptanceStatus.Declined));

  return (
    <>
      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={task.statusType} />
            {isOverdue(task) ? <TaskChip tone="danger">Quá hạn</TaskChip> : null}
            {task.statusType === TaskStatusType.ClientReview ? (
              <TaskChip tone="violet">Chờ khách {daysSince(task.statusChangedAt)} ngày</TaskChip>
            ) : null}
            {task.revisionCount > 0 ? <TaskChip>Vòng {task.revisionCount + 1}</TaskChip> : null}
            <TaskChip tone={isPublication ? 'primary' : 'muted'}>{TASK_TYPE_LABELS[task.taskType ?? TaskType.Normal]}</TaskChip>
          </div>
          <h3 className="text-lg leading-snug font-semibold">{task.title}</h3>
        </div>

        <RescheduleRequestPanel
          task={task}
          canReview={manage}
          isTaskOwner={isOwner}
          canConfirmFinal={detail.canConfirmFinal(task)}
          hasSupervisors={detail.hasSupervisors}
          currentUserId={currentUserId}
          nameOf={detail.memberName}
          busy={busyTaskId === task._id}
          onReview={(requestId, approved, note) =>
            detail
              .runTaskAction(
                task._id,
                () => reviewRescheduleRequest(task._id, requestId, approved, note),
                approved
                  ? detail.dueDateNeedsSupervisor(task)
                    ? 'Đã duyệt, chờ người giám sát xác nhận'
                    : 'Đã duyệt dời deadline'
                  : 'Đã từ chối, giữ deadline cũ',
              )
              .then(Boolean)
          }
        />

        <TaskAiredPanel
          task={task}
          canMark={canMutateTasks && (canManageTasks || isOwner)}
          busy={busyTaskId === task._id}
          nameOf={detail.memberName}
          onMark={(aired, url) =>
            detail
              .runTaskAction(task._id, () => markTaskAired(task._id, aired, url), aired ? 'Đã xác nhận bài đã air – tính vào KPI đợt' : 'Đã huỷ xác nhận air')
              .then(Boolean)
          }
        />

        <TaskWorkflowPanel key={`${task._id}-${task.statusType}-${task.acceptance.status}`} task={task} detail={detail} />

        <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2.5 text-sm">
          <Meta label="Trạng thái">
            {canMove ? (
              <Select
                value={task.statusType}
                disabled={busyTaskId === task._id}
                onValueChange={(value) => void detail.move(task, value as TaskStatusType)}
              >
                <SelectTrigger size="sm" className="h-7 w-48" aria-label="Chuyển trạng thái"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TASK_STATUS_ORDER.map((status) => (
                    <SelectItem key={status} value={status} disabled={!detail.canMoveToStatus(status)}>
                      <StatusDot status={status} />
                      {TASK_STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              TASK_STATUS_LABELS[task.statusType]
            )}
          </Meta>
          <Meta label="Người phụ trách">
            <Person userId={task.ownerId} detail={detail} isMe={task.ownerId === currentUserId} />
          </Meta>
          <Meta label="Người duyệt">
            {task.reviewerId ? (
              <Person userId={task.reviewerId} detail={detail} isMe={task.reviewerId === currentUserId} />
            ) : (
              <span className="text-muted-foreground">Leader dự án</span>
            )}
          </Meta>
          <Meta label="Tiếp nhận">{ACCEPTANCE_LABELS[task.acceptance.status]}</Meta>
          {task.acceptance.reason ? <Meta label="Lý do báo bận">{task.acceptance.reason}</Meta> : null}
          {task.collaboratorIds?.length ? (
            <Meta label="Phối hợp">
              <span className="flex flex-col gap-1.5">
                {task.collaboratorIds.map((id) => <Person key={id} userId={id} detail={detail} isMe={id === currentUserId} />)}
              </span>
            </Meta>
          ) : null}
          <Meta label="Hạn hoàn thành">
            <span className="flex flex-wrap items-center gap-2">
              <span className={isOverdue(task) ? 'font-semibold text-danger' : undefined}>{formatDate(task.dueDate, 'Chưa đặt hạn')}</span>
              {pendingRequest ? (
                <span className="rounded-full bg-amber-100 px-2 text-[10px] font-bold text-amber-800">{pendingRequest.status === DueDateChangeStatus.LeaderApproved ? 'Chờ giám sát xác nhận' : 'Chờ duyệt'} dời → {formatDate(pendingRequest.newDueDate)}</span>
              ) : approvedChanges ? (
                <span className="rounded-full bg-emerald-100 px-2 text-[10px] font-bold text-emerald-800">Đã dời {approvedChanges} lần</span>
              ) : null}
              {canReschedule ? (
                <RescheduleButton
                  task={task}
                  size="xs"
                  asRequest={selfRequest}
                  needsSupervisor={!selfRequest && detail.dueDateNeedsSupervisor(task)}
                  maxDateKey={toDateKey(selectedCycle?.acceptanceDueDate) || undefined}
                  busy={busyTaskId === task._id}
                  onConfirm={(dueDate, reason) =>
                    detail
                      .runTaskAction(
                        task._id,
                        () => rescheduleTask(task._id, { dueDate, reason }),
                        selfRequest
                          ? 'Đã gửi yêu cầu dời deadline, chờ duyệt'
                          : detail.dueDateNeedsSupervisor(task)
                            ? 'Đã gửi, chờ người giám sát xác nhận'
                            : 'Đã dời deadline',
                      )
                      .then(Boolean)
                  }
                />
              ) : null}
            </span>
          </Meta>
          {isPublication ? <Meta label="Ngày giờ air">{formatDateTime(task.airAt)}</Meta> : null}
          {isPublication ? <Meta label="Loại nội dung">{task.contentType ? CONTENT_TYPE_LABELS[task.contentType] : <span className="text-danger">Chưa chọn – sửa task để chọn Post/Video</span>}</Meta> : null}
          {selectedCycle ? <Meta label="Đợt">{selectedCycle.name}</Meta> : null}
          <Meta label="Số lần sửa">{task.revisionCount}</Meta>
          {task.submissionNote ? <Meta label="Ghi chú nộp duyệt">{task.submissionNote}</Meta> : null}
        </dl>

        {/* Đã gửi Zalo cho ai, đã mở chưa (đổi người phụ trách / trạng thái → tải lại) */}
        <TaskZaloDeliveries taskId={task._id} refreshKey={`${task.ownerId}:${task.statusType}:${task.acceptance.status}`} />

        <section className="space-y-1.5">
          <h4 className="text-xs font-medium text-muted-foreground">Mô tả</h4>
          <RichTextView value={task.description} empty="Chưa có mô tả." />
        </section>

        <ReviewRounds task={task} nameOf={detail.memberName} />

        <DueDateHistory items={task.dueDateHistory} nameOf={detail.memberName} />

        <TaskAttachments
          taskId={task._id}
          canAdd={canMutateTasks && (canManageTasks || task.ownerId === currentUserId || (task.collaboratorIds ?? []).includes(currentUserId ?? ''))}
          canRemove={(attachment) => canMutateTasks && (canManageTasks || attachment.createdBy === currentUserId)}
          onCountChange={(count) => detail.setAttachmentCount(task._id, count)}
        />

        <TaskComments
          taskId={task._id}
          currentUserId={currentUserId}
          currentUserName={detail.currentUserName}
          isAdmin={detail.isAdmin}
          reviewerId={task.reviewerId}
          roleOf={detail.roleOf}
          onCountChange={(count) => detail.setCommentCount(task._id, count)}
        />

        {/* Chuỗi công việc: Brief → Design … */}
        {task.previousTaskId || props.nextTasks.length || manage ? (
          <section className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Link2 className="size-3.5" />Chuỗi công việc
            </h4>
            {task.previousTaskId ? (
              <LinkedRow label="Dựa trên">
                <TaskLink id={task.previousTaskId} {...props} />
              </LinkedRow>
            ) : null}
            {props.nextTasks.map((next) => (
              <LinkedRow key={next._id} label="Tiếp theo">
                <TaskLink id={next._id} {...props} />
                <span className="text-xs text-muted-foreground">
                  {detail.memberName(next.ownerId)} · {TASK_STATUS_LABELS[next.statusType]}
                </span>
              </LinkedRow>
            ))}
            {manage ? (
              <Button variant="outline" size="sm" onClick={props.onCreateNext}>
                <Plus />Tạo task tiếp theo
              </Button>
            ) : null}
          </section>
        ) : null}
      </div>

      {manage ? (
        <footer className="flex justify-between gap-2 border-t px-5 py-3">
          <Button variant="ghost" size="sm" className="text-danger hover:text-danger" onClick={() => setConfirmArchive(true)}>
            <Archive />Lưu trữ
          </Button>
          <Button variant="outline" size="sm" onClick={props.onEdit}>
            <Pencil />Chỉnh sửa
          </Button>
        </footer>
      ) : null}

      <Dialog open={confirmArchive} onOpenChange={setConfirmArchive}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Lưu trữ task?</DialogTitle>
            <DialogDescription>“{task.title}” sẽ bị ẩn khỏi bảng. Lịch sử vẫn được giữ lại.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmArchive(false)}>Hủy</Button>
            <Button
              variant="destructive"
              disabled={busyTaskId === task._id}
              onClick={() =>
                void detail.archive(task).then((ok) => {
                  setConfirmArchive(false);
                  if (ok) props.onArchived();
                })
              }
            >
              Lưu trữ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Avatar + tên + nhãn vai trò (màu theo vai trò) */
function Person({ userId, detail, isMe }: { userId: string; detail: ProjectDetail; isMe: boolean }) {
  const role = detail.memberRole(userId);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <UserAvatar name={detail.memberName(userId)} role={role} size="sm" />
      <span className="font-medium">{detail.memberName(userId)}{isMe ? <span className="font-normal text-muted-foreground"> (bạn)</span> : null}</span>
      {role ? <RoleBadge role={role} size="sm" /> : null}
    </span>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="pt-0.5 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

function LinkedRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border px-3 py-2 text-sm">
      <span className="w-16 shrink-0 text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function TaskLink({ id, linkedTaskTitle, canOpenTask, onOpenTask }: { id: string } & TaskDetailProps) {
  const title = linkedTaskTitle(id);
  return canOpenTask(id) ? (
    <button type="button" className="min-w-0 truncate font-medium text-primary hover:underline" onClick={() => onOpenTask(id)}>
      {title}
    </button>
  ) : (
    <span className="min-w-0 truncate font-medium">{title}</span>
  );
}
