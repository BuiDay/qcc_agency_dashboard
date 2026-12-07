'use client';

import { useEffect, useState } from 'react';
import { ZaloDeliveryStatus } from '@qcc/shared';
import { MessageCircle } from 'lucide-react';
import { getTaskZaloDeliveries, type ZaloTaskDelivery } from '@/features/zalo/api/zalo-api';
import { formatDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';

const STATUS: Record<ZaloDeliveryStatus, { label: string; className: string }> = {
  [ZaloDeliveryStatus.Sent]: { label: 'Đã gửi', className: 'bg-sky-100 text-sky-800' },
  [ZaloDeliveryStatus.Failed]: { label: 'Gửi lỗi', className: 'bg-red-100 text-red-800' },
  [ZaloDeliveryStatus.NotLinked]: { label: 'Chưa kết nối Zalo', className: 'bg-amber-100 text-amber-800' },
};

/**
 * "Tin Zalo": mỗi người nhận 1 dòng – tin gần nhất đã gửi / lỗi / chưa kết nối, và đã bấm mở chưa.
 * Zalo không báo "đã xem" → "Đã mở" = người nhận bấm link trong tin.
 */
export function TaskZaloDeliveries({ taskId, refreshKey }: { taskId: string; refreshKey?: string }) {
  const [rows, setRows] = useState<ZaloTaskDelivery[] | null>(null);

  useEffect(() => {
    let active = true;
    // Tin gửi chạy nền sau thao tác → đợi 1 chút rồi tải
    const timer = window.setTimeout(() => {
      getTaskZaloDeliveries(taskId)
        .then((data) => active && setRows(data))
        .catch(() => active && setRows([]));
    }, 800);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [taskId, refreshKey]);

  if (!rows?.length) return null;

  return (
    <section className="space-y-1.5">
      <h4 className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <MessageCircle className="size-3.5" />Tin Zalo
      </h4>
      <ul className="space-y-1 rounded-xl border bg-muted/30 p-2">
        {rows.map((row) => {
          const status = STATUS[row.status];
          return (
            <li key={row.userId} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-semibold">{row.name || 'Không rõ'}</span>
              <span className={cn('rounded-full px-2 py-px text-[10px] font-bold', status.className)}>{status.label}</span>
              {row.status === ZaloDeliveryStatus.Sent ? (
                row.openedAt ? (
                  <span className="font-semibold text-emerald-700">Đã mở {formatDateTime(row.openedAt)}</span>
                ) : (
                  <span className="text-muted-foreground">Chưa mở</span>
                )
              ) : null}
              <span className="text-muted-foreground">
                · {formatDateTime(row.sentAt ?? undefined, '')}
                {row.total > 1 ? ` · ${row.total} tin` : ''}
              </span>
              {row.status === ZaloDeliveryStatus.Failed && row.error ? (
                <span className="basis-full text-[11px] text-danger">{row.error}</span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
