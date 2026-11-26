'use client';

import { useState } from 'react';
import { AcceptanceStatus, SUBMITTABLE_STATUSES, TaskReviewResult, TaskStatusType } from '@qcc/shared';
import {
  acceptTask,
  ApiTask,
  declineTask,
  reviewClientTask,
  rescheduleTask,
  reviewTask,
  submitTask,
} from '@/features/tasks/api/tasks-api';
import { RescheduleButton } from '@/features/tasks/components/reschedule-button';
import { toDateKey } from '@/lib/dates';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { latestRevisionFeedback } from '@/features/tasks/components/review-rounds';
import type { ProjectDetail } from './use-project-detail';

/**
 * Các bước quy trình hiện theo vai trò + trạng thái:
 * người được giao: tiếp nhận / báo bận / nộp duyệt; Leader: duyệt nội bộ / ghi nhận khách duyệt.
 */
export function TaskWorkflowPanel({ task, detail }: { task: ApiTask; detail: ProjectDetail }) {
  const { canMutateTasks, canManageTasks, isAdmin, isProjectLeader, currentUserId, busyTaskId } = detail;
  const [note, setNote] = useState('');
  const busy = busyTaskId === task._id;
  /** Góp ý trả về gần nhất – hiện lại khi người làm nộp lại */
  const feedback = latestRevisionFeedback(task);
  const isOwner = task.ownerId === currentUserId;
  const pending = task.acceptance.status === AcceptanceStatus.Pending && task.statusType !== TaskStatusType.Done;

  const run = (action: () => Promise<ApiTask>, success: string) =>
    void detail.runTaskAction(task._id, action, success).then((updated) => {
      if (updated) setNote('');
    });

  /** Dời deadline qua API; accept=true → nhận việc kèm hạn mới */
  const reschedule = (accept: boolean, success: string) => (dueDate: string, reason: string) =>
    detail.runTaskAction(task._id, () => rescheduleTask(task._id, { dueDate, reason, accept }), success).then(Boolean);
  const maxDateKey = toDateKey(detail.selectedCycle?.acceptanceDueDate) || undefined;

  if (!canMutateTasks) return null;

  // 0. Người thực hiện báo bận → Leader/Admin dời deadline & giao lại (hoặc đổi người trong Chỉnh sửa)
  if (task.acceptance.status === AcceptanceStatus.Declined && task.statusType !== TaskStatusType.Done) {
    if (!canManageTasks) {
      return isOwner ? <Notice>Bạn đã báo bận. Leader sẽ dời deadline hoặc giao task cho người khác.</Notice> : null;
    }
    return (
      <section className="space-y-2 rounded-lg border border-danger/25 bg-danger/5 p-3">
        <h4 className="text-sm font-semibold text-danger">{detail.memberName(task.ownerId)} báo bận</h4>
        <p className="text-sm break-words whitespace-pre-line">“{task.acceptance.reason || 'Không ghi lý do'}”</p>
        <p className="text-xs text-muted-foreground">Dời deadline để người này nhận lại, hoặc bấm Chỉnh sửa để giao cho người khác.</p>
        <div className="flex justify-end">
          <RescheduleButton
            task={task}
            mode="reassign"
            asRequest={false}
            maxDateKey={maxDateKey}
            busy={busy}
            onConfirm={reschedule(false, 'Đã dời deadline, chờ người thực hiện tiếp nhận lại')}
          />
        </div>
      </section>
    );
  }

  // 1. Chờ tiếp nhận
  if (pending) {
    if (!isOwner && !isAdmin) {
      return (
        <Notice>
          Task đang giao cho {detail.memberName(task.ownerId)}. Chỉ người được giao mới tiếp nhận hoặc báo bận.
          {isProjectLeader ? ' Bạn có thể đổi người phụ trách trong phần chỉnh sửa.' : ''}
        </Notice>
      );
    }
    if (!isOwner) return null; // Admin không nhận thay
    return (
      <Step title="Bạn được giao task này">
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nếu bận: nêu lý do để Leader giao lại…" />
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !note.trim()}
            title={!note.trim() ? 'Nhập lý do báo bận' : undefined}
            onClick={() => run(() => declineTask(task._id, note.trim()), 'Đã báo bận, Leader sẽ giao lại')}
          >
            Báo bận
          </Button>
          <RescheduleButton
            task={task}
            mode="accept"
            asRequest
            maxDateKey={maxDateKey}
            busy={busy}
            onConfirm={reschedule(true, 'Đã tiếp nhận task, yêu cầu dời deadline đang chờ duyệt')}
          />
          <Button size="sm" disabled={busy} onClick={() => run(() => acceptTask(task._id), 'Đã tiếp nhận task')}>
            Tiếp nhận
          </Button>
        </div>
      </Step>
    );
  }

  // 2. Nộp duyệt
  if ((isOwner || isAdmin) && task.acceptance.status === AcceptanceStatus.Accepted && SUBMITTABLE_STATUSES.includes(task.statusType)) {
    return (
      <Step title={task.statusType === TaskStatusType.Revision ? 'Nộp lại sau chỉnh sửa' : 'Nộp duyệt'}>
        {feedback && task.statusType === TaskStatusType.Revision ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
            <p className="text-xs font-semibold text-amber-800">
              Góp ý cần sửa ({feedback.source === 'client' ? 'khách' : 'duyệt nội bộ'} · {detail.memberName(feedback.by)}):
            </p>
            <p className="mt-0.5 break-words whitespace-pre-line text-amber-950">{feedback.note}</p>
          </div>
        ) : null}
        <Textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={task.statusType === TaskStatusType.Revision ? 'Đã sửa những gì? Link file bản mới…' : 'Ghi chú cho Leader: phần đã làm, link file…'}
        />
        <div className="flex justify-end">
          <Button size="sm" disabled={busy} onClick={() => run(() => submitTask(task._id, note.trim()), 'Đã gửi task để duyệt nội bộ')}>
            Nộp duyệt
          </Button>
        </div>
      </Step>
    );
  }

  // 3. Leader duyệt nội bộ / ghi nhận khách duyệt
  const reviewStep =
    task.statusType === TaskStatusType.InternalReview
      ? { title: 'Duyệt nội bộ', approve: 'Duyệt', api: reviewTask, ok: 'Đã duyệt, chuyển sang Khách duyệt', back: 'Đã trả task về chỉnh sửa', placeholder: 'Góp ý cho người làm…' }
      : task.statusType === TaskStatusType.ClientReview
        ? { title: 'Ghi nhận phản hồi khách', approve: 'Khách đã duyệt', api: reviewClientTask, ok: 'Đã ghi nhận khách duyệt', back: 'Đã ghi nhận yêu cầu chỉnh sửa', placeholder: 'Ý kiến của khách…' }
        : null;
  // Duyệt nội bộ: Leader/Admin hoặc người duyệt của task; ghi nhận khách: chỉ Leader/Admin
  const canReviewStep =
    task.statusType === TaskStatusType.InternalReview
      ? canManageTasks || task.reviewerId === currentUserId
      : canManageTasks;
  if (canReviewStep && reviewStep) {
    return (
      <Step title={reviewStep.title}>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={reviewStep.placeholder} />
        <p className="text-xs text-muted-foreground">Góp ý được lưu theo từng vòng trong “Các vòng duyệt & góp ý”. Trả về chỉnh sửa bắt buộc ghi góp ý.</p>
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy || !note.trim()}
            title={!note.trim() ? 'Ghi góp ý trước khi trả về' : undefined}
            onClick={() => run(() => reviewStep.api(task._id, TaskReviewResult.RevisionRequired, note.trim()), reviewStep.back)}
          >
            Trả về chỉnh sửa
          </Button>
          <Button size="sm" disabled={busy} onClick={() => run(() => reviewStep.api(task._id, TaskReviewResult.Approved, note.trim()), reviewStep.ok)}>
            {reviewStep.approve}
          </Button>
        </div>
      </Step>
    );
  }

  return null;
}

function Step({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-lg border border-primary/20 bg-accent/50 p-3">
      <h4 className="text-sm font-medium">{title}</h4>
      {children}
    </section>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">{children}</p>;
}
