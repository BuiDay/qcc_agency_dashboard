'use client';

import { DueDateChangeSource, DueDateChangeStatus } from '@qcc/shared';
import { ArrowRight, History } from 'lucide-react';
import type { ApiDueDateChange } from '@/features/tasks/api/tasks-api';
import { formatDate, formatDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';

const SOURCE_LABELS: Record<DueDateChangeSource, string> = {
  [DueDateChangeSource.Reschedule]: 'Dời deadline',
  [DueDateChangeSource.AcceptWithNewDate]: 'Nhận việc kèm xin dời',
  [DueDateChangeSource.Edit]: 'Sửa task',
};

const STATUS: Record<DueDateChangeStatus, { label: string; tone: string; line: string }> = {
  [DueDateChangeStatus.Pending]: { label: 'Chờ duyệt', tone: 'bg-amber-100 text-amber-800', line: 'border-amber-300' },
  [DueDateChangeStatus.LeaderApproved]: { label: 'Chờ giám sát xác nhận · vẫn tính trễ', tone: 'bg-orange-100 text-orange-800', line: 'border-orange-300' },
  [DueDateChangeStatus.Approved]: { label: 'Đã duyệt · không tính trễ', tone: 'bg-emerald-100 text-emerald-800', line: 'border-emerald-300' },
  [DueDateChangeStatus.Rejected]: { label: 'Từ chối · giữ hạn cũ', tone: 'bg-red-100 text-red-700', line: 'border-red-300' },
};

/** Lịch sử đổi / xin đổi deadline (mới nhất trên cùng); ẩn khi chưa có */
export function DueDateHistory({ items, nameOf }: { items?: ApiDueDateChange[]; nameOf: (userId: string) => string }) {
  if (!items?.length) return null;
  const sorted = [...items].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  return (
    <section className="space-y-2" aria-label="Lịch sử deadline">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <History className="size-3.5" />
        Lịch sử deadline <span className="tabular-nums">({items.length})</span>
      </h4>
      <ol className="space-y-2.5">
        {sorted.map((item) => {
          const status = STATUS[item.status];
          // Người thực hiện tự xin → hiện người duyệt; Leader/Admin tự đổi → không cần
          const reviewedByOther = item.reviewedBy && item.reviewedBy !== item.requestedBy;
          const isRequest = item.status === DueDateChangeStatus.Pending || reviewedByOther || Boolean(item.leaderReviewedBy && item.leaderReviewedBy !== item.requestedBy);
          const source = item.source === DueDateChangeSource.Reschedule && isRequest ? 'Xin dời deadline' : SOURCE_LABELS[item.source];
          return (
            <li key={item._id} className={cn('border-l-2 pl-3 text-sm', status.line)}>
              <p className="flex flex-wrap items-center gap-1.5 font-semibold">
                <span className="text-muted-foreground line-through decoration-1">{formatDate(item.previousDueDate, 'Chưa đặt')}</span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
                <span className={item.status === DueDateChangeStatus.Rejected ? 'text-muted-foreground line-through decoration-1' : undefined}>
                  {formatDate(item.newDueDate)}
                </span>
                <span className={cn('rounded-full px-2 text-[10px] font-bold', status.tone)}>{status.label}</span>
              </p>
              {item.reason ? <p className="mt-0.5 break-words whitespace-pre-line">“{item.reason}”</p> : null}
              <p className="mt-0.5 text-xs text-muted-foreground">
                {nameOf(item.requestedBy)} · {source} · {formatDateTime(item.requestedAt)}
              </p>
              {item.leaderReviewedBy && item.leaderReviewedBy !== item.requestedBy ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Leader {nameOf(item.leaderReviewedBy)} duyệt{item.leaderReviewedAt ? ` · ${formatDateTime(item.leaderReviewedAt)}` : ''}
                  {item.leaderReviewNote ? ` – “${item.leaderReviewNote}”` : ''}
                </p>
              ) : null}
              {reviewedByOther ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {item.status === DueDateChangeStatus.Approved ? (item.leaderReviewedBy ? 'Giám sát xác nhận' : 'Duyệt') : 'Từ chối'} bởi {nameOf(item.reviewedBy!)}
                  {item.reviewedAt ? ` · ${formatDateTime(item.reviewedAt)}` : ''}
                  {item.reviewNote ? ` – “${item.reviewNote}”` : ''}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
