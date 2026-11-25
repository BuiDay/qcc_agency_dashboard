'use client';

import { useState } from 'react';
import { ArrowRight, CalendarClock } from 'lucide-react';
import { type ApiTask, pendingDueDateRequest } from '@/features/tasks/api/tasks-api';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { formatDate, formatDateTime } from '@/lib/dates';

interface RescheduleRequestPanelProps {
  task: ApiTask;
  /** Leader dự án / Admin: được duyệt */
  canReview: boolean;
  currentUserId?: string;
  nameOf: (userId: string) => string;
  busy: boolean;
  onReview: (requestId: string, approved: boolean, note: string) => Promise<boolean>;
}

/** Yêu cầu dời deadline đang chờ duyệt: Leader/Admin duyệt (không tính trễ) hoặc từ chối (giữ hạn cũ) */
export function RescheduleRequestPanel({ task, canReview, currentUserId, nameOf, busy, onReview }: RescheduleRequestPanelProps) {
  const [note, setNote] = useState('');
  const request = pendingDueDateRequest(task);
  if (!request) return null;
  const mine = request.requestedBy === currentUserId;
  if (!canReview && !mine) return null;

  const review = (approved: boolean) => void onReview(request._id, approved, note.trim()).then((ok) => ok && setNote(''));

  return (
    <section className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
        <CalendarClock className="size-4" />
        {mine ? 'Bạn đã xin dời deadline – chờ duyệt' : `${nameOf(request.requestedBy)} xin dời deadline`}
      </h4>
      <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
        <span className="text-muted-foreground">{formatDate(task.dueDate, 'Chưa đặt')}</span>
        <ArrowRight className="size-3.5 text-amber-600" />
        <span>{formatDate(request.newDueDate)}</span>
      </p>
      {request.reason ? <p className="text-sm break-words whitespace-pre-line">“{request.reason}”</p> : null}
      <p className="text-xs text-muted-foreground">Gửi lúc {formatDateTime(request.requestedAt)} · Trong lúc chờ, deadline hiện tại vẫn áp dụng.</p>
      {canReview ? (
        <>
          <Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ghi chú cho người thực hiện (không bắt buộc)…" className="bg-card" />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" disabled={busy} onClick={() => review(false)}>Từ chối – giữ hạn cũ</Button>
            <Button size="sm" disabled={busy} onClick={() => review(true)}>Duyệt – không tính trễ</Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
