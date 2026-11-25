'use client';

import { DueDateChangeSource } from '@qcc/shared';
import { ArrowRight, History } from 'lucide-react';
import type { ApiDueDateChange } from '@/features/tasks/api/tasks-api';
import { formatDate, formatDateTime } from '@/lib/dates';

const SOURCE_LABELS: Record<DueDateChangeSource, string> = {
  [DueDateChangeSource.Reschedule]: 'Dời deadline',
  [DueDateChangeSource.AcceptWithNewDate]: 'Nhận việc kèm dời deadline',
  [DueDateChangeSource.Edit]: 'Sửa task',
};

/** Lịch sử đổi deadline (mới nhất trên cùng); ẩn khi chưa đổi lần nào */
export function DueDateHistory({ items, nameOf }: { items?: ApiDueDateChange[]; nameOf: (userId: string) => string }) {
  if (!items?.length) return null;
  const sorted = [...items].sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  return (
    <section className="space-y-2" aria-label="Lịch sử deadline">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <History className="size-3.5" />
        Lịch sử deadline <span className="tabular-nums">({items.length} lần đổi)</span>
      </h4>
      <ol className="space-y-2 border-l-2 border-amber-200 pl-3">
        {sorted.map((item) => (
          <li key={item._id} className="text-sm">
            <p className="flex flex-wrap items-center gap-1.5 font-semibold">
              <span className="text-muted-foreground line-through decoration-1">{formatDate(item.previousDueDate, 'Chưa đặt')}</span>
              <ArrowRight className="size-3.5 text-amber-600" />
              <span>{formatDate(item.newDueDate)}</span>
            </p>
            {item.reason ? <p className="mt-0.5 text-sm break-words whitespace-pre-line">“{item.reason}”</p> : null}
            <p className="mt-0.5 text-xs text-muted-foreground">
              {nameOf(item.changedBy)} · {SOURCE_LABELS[item.source]} · {formatDateTime(item.changedAt)}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
