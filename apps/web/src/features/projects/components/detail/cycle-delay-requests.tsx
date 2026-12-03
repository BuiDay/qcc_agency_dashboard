'use client';

import { useState } from 'react';
import { CycleDelayStatus } from '@qcc/shared';
import type { ApiCycleDelayRequest } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { TaskChip } from '@/features/tasks/components/task-status';
import { formatDate, tomorrowKey } from '@/lib/dates';

const STATUS: Record<CycleDelayStatus, { label: string; tone: 'warning' | 'primary' | 'danger' | 'muted' }> = {
  [CycleDelayStatus.Pending]: { label: 'Chờ Admin duyệt', tone: 'warning' },
  [CycleDelayStatus.Approved]: { label: 'Đã duyệt · chờ Leader chọn ngày', tone: 'primary' },
  [CycleDelayStatus.Rejected]: { label: 'Đã từ chối', tone: 'danger' },
  [CycleDelayStatus.Applied]: { label: 'Đã áp dụng hạn mới', tone: 'muted' },
};

interface CycleDelayRequestsProps {
  requests: ApiCycleDelayRequest[];
  /** Admin duyệt/từ chối yêu cầu đang chờ */
  canReview: boolean;
  /** Leader chọn hạn mới sau khi được duyệt (chỉ khi đợt đang thực hiện) */
  canSetDate: boolean;
  saving: boolean;
  onReview: (requestId: string, approved: boolean, note: string) => Promise<boolean>;
  onSetDate: (requestId: string, dateKey: string) => Promise<boolean>;
}

/** Lịch sử yêu cầu gia hạn nghiệm thu của đợt */
export function CycleDelayRequests({ requests, canReview, canSetDate, saving, onReview, onSetDate }: CycleDelayRequestsProps) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [dates, setDates] = useState<Record<string, string>>({});
  const [noteError, setNoteError] = useState('');

  if (!requests.length) return null;

  return (
    <div className="divide-y border-t">
      {[...requests].reverse().map((request) => {
        const note = notes[request._id]?.trim() ?? '';
        return (
          <article key={request._id} className="grid gap-3 px-4 py-3 md:grid-cols-[1fr_minmax(0,22rem)]">
            <div className="min-w-0 space-y-1 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <TaskChip tone={STATUS[request.status].tone}>{STATUS[request.status].label}</TaskChip>
                <span className="text-xs text-muted-foreground">
                  Gửi {formatDate(request.requestedAt)} · Hạn cũ {formatDate(request.previousAcceptanceDueDate)}
                  {request.newAcceptanceDueDate ? ` · Hạn mới ${formatDate(request.newAcceptanceDueDate)}` : ''}
                </span>
              </div>
              <p className="whitespace-pre-line">{request.reason}</p>
              {request.reviewNote ? <p className="text-muted-foreground">Ý kiến Admin: {request.reviewNote}</p> : null}
            </div>

            {canReview && request.status === CycleDelayStatus.Pending ? (
              <div className="space-y-2">
                <Textarea
                  rows={2}
                  placeholder="Ghi chú (bắt buộc nếu từ chối)"
                  value={notes[request._id] ?? ''}
                  onChange={(event) => {
                    setNoteError('');
                    setNotes({ ...notes, [request._id]: event.target.value });
                  }}
                />
                {noteError ? <p className="text-xs text-danger">{noteError}</p> : null}
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => (note ? void onReview(request._id, false, note) : setNoteError('Nhập lý do từ chối.'))}
                  >
                    Từ chối
                  </Button>
                  <Button size="sm" disabled={saving} onClick={() => void onReview(request._id, true, note)}>
                    Duyệt gia hạn
                  </Button>
                </div>
              </div>
            ) : null}

            {canSetDate && request.status === CycleDelayStatus.Approved ? (
              <div className="flex items-end gap-2">
                <label className="flex-1 space-y-1 text-xs font-medium">
                  Hạn nghiệm thu mới
                  <Input
                    type="date"
                    min={tomorrowKey()}
                    value={dates[request._id] ?? ''}
                    onChange={(event) => setDates({ ...dates, [request._id]: event.target.value })}
                  />
                </label>
                <Button
                  size="sm"
                  className="h-9"
                  disabled={saving || !dates[request._id]}
                  onClick={() => void onSetDate(request._id, dates[request._id])}
                >
                  Lưu hạn mới
                </Button>
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
