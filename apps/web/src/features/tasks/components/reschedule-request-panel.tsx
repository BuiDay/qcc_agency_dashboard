'use client';

import { useState } from 'react';
import { DueDateChangeStatus } from '@qcc/shared';
import { ArrowRight, CalendarClock, ShieldCheck } from 'lucide-react';
import { type ApiTask, pendingDueDateRequest } from '@/features/tasks/api/tasks-api';
import { isOverdue } from '@/features/tasks/components/task-status';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { formatDate, formatDateTime } from '@/lib/dates';

interface RescheduleRequestPanelProps {
  task: ApiTask;
  /** Leader dự án / Admin: được duyệt */
  canReview: boolean;
  /** Mình là người phụ trách task → không được duyệt yêu cầu trên task này */
  isTaskOwner: boolean;
  /** Mình được xác nhận bước cuối (task quá hạn): người giám sát, hoặc Admin khác khi giám sát là người phụ trách */
  canConfirmFinal: boolean;
  /** Dự án có người giám sát */
  hasSupervisors: boolean;
  currentUserId?: string;
  nameOf: (userId: string) => string;
  busy: boolean;
  onReview: (requestId: string, approved: boolean, note: string) => Promise<boolean>;
}

/**
 * Yêu cầu dời deadline đang xử lý.
 * Trước hạn: Leader duyệt là xong. Đã quá hạn + dự án có giám sát: Leader duyệt → người giám sát xác nhận
 * (chưa xác nhận thì deadline chưa đổi, vẫn tính trễ). Người giám sát có thể quyết định ở bất kỳ bước nào.
 */
export function RescheduleRequestPanel(props: RescheduleRequestPanelProps) {
  const { task, canReview, isTaskOwner, canConfirmFinal, hasSupervisors, currentUserId, nameOf, busy, onReview } = props;
  const [note, setNote] = useState('');
  const request = pendingDueDateRequest(task);
  if (!request) return null;
  const mine = request.requestedBy === currentUserId;
  const waitingSupervisor = request.status === DueDateChangeStatus.LeaderApproved;
  if (!canReview && !mine && !isTaskOwner && !canConfirmFinal) return null;

  // Ai được bấm ở bước này
  // Không ai duyệt yêu cầu của chính mình / trên task mình phụ trách
  const canAct = !mine && !isTaskOwner && (waitingSupervisor ? canConfirmFinal : canReview || canConfirmFinal);
  // Leader duyệt task quá hạn → còn bước xác nhận cuối
  const goesToSupervisor = !waitingSupervisor && !canConfirmFinal && hasSupervisors && isOverdue(task);
  const approveLabel = canConfirmFinal && isOverdue(task) && hasSupervisors
    ? 'Xác nhận – không tính trễ'
    : goesToSupervisor
      ? 'Duyệt – chuyển giám sát xác nhận'
      : 'Duyệt – không tính trễ';
  const review = (approved: boolean) => void onReview(request._id, approved, note.trim()).then((ok) => ok && setNote(''));

  const title = waitingSupervisor
    ? 'Chờ người giám sát xác nhận dời deadline'
    : mine
      ? 'Bạn đã xin dời deadline – chờ duyệt'
      : `${nameOf(request.requestedBy)} xin dời deadline`;

  return (
    <section className={waitingSupervisor ? 'space-y-2 rounded-lg border border-orange-300 bg-orange-50 p-3' : 'space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3'}>
      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
        {waitingSupervisor ? <ShieldCheck className="size-4" /> : <CalendarClock className="size-4" />}
        {title}
      </h4>
      <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
        <span className="text-muted-foreground">{formatDate(task.dueDate, 'Chưa đặt')}</span>
        <ArrowRight className="size-3.5 text-amber-600" />
        <span>{formatDate(request.newDueDate)}</span>
      </p>
      {request.reason ? <p className="text-sm break-words whitespace-pre-line">“{request.reason}”</p> : null}
      <p className="text-xs text-muted-foreground">
        {nameOf(request.requestedBy)} gửi lúc {formatDateTime(request.requestedAt)}
        {waitingSupervisor && request.leaderReviewedBy && request.leaderReviewedBy !== request.requestedBy
          ? ` · Leader ${nameOf(request.leaderReviewedBy)} đã duyệt${request.leaderReviewNote ? `: “${request.leaderReviewNote}”` : ''}`
          : ''}
      </p>
      <p className="text-xs font-medium text-amber-900">
        {waitingSupervisor || goesToSupervisor
          ? 'Task đã quá hạn: deadline chỉ đổi khi người giám sát xác nhận. Chưa xác nhận thì vẫn tính trễ.'
          : 'Trong lúc chờ, deadline hiện tại vẫn áp dụng.'}
      </p>
      {canAct ? (
        <>
          <Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ghi chú (không bắt buộc)…" className="bg-card" />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => review(false)}>Từ chối – giữ hạn cũ</Button>
            <Button size="sm" disabled={busy} onClick={() => review(true)}>{approveLabel}</Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
