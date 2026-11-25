'use client';

import { useState } from 'react';
import { CONTENT_TYPE_LABELS, TaskStatusType, TaskType } from '@qcc/shared';
import { CheckCircle2, ExternalLink, Radio } from 'lucide-react';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDateTime } from '@/lib/dates';

interface TaskAiredPanelProps {
  task: ApiTask;
  /** Người thực hiện hoặc Leader/Admin, trong đợt đang mở */
  canMark: boolean;
  busy: boolean;
  nameOf: (userId: string) => string;
  onMark: (aired: boolean, url: string) => Promise<boolean>;
}

/** Lịch lên bài: xác nhận "Đã air" (chỉ bài đã air mới tính KPI đợt) */
export function TaskAiredPanel({ task, canMark, busy, nameOf, onMark }: TaskAiredPanelProps) {
  const [url, setUrl] = useState('');
  if (task.taskType !== TaskType.Publication) return null;
  const type = task.contentType ? CONTENT_TYPE_LABELS[task.contentType] : 'Nội dung';

  if (task.airedAt) {
    return (
      <section className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
        <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-emerald-800">{type} đã air · tính vào KPI đợt</p>
          <p className="text-xs text-emerald-700">
            Xác nhận lúc {formatDateTime(task.airedAt)}{task.airedBy ? ` bởi ${nameOf(task.airedBy)}` : ''}
          </p>
        </div>
        {task.airedUrl ? (
          <Button size="sm" variant="outline" asChild>
            <a href={task.airedUrl} target="_blank" rel="noopener noreferrer"><ExternalLink />Xem bài đăng</a>
          </Button>
        ) : null}
        {canMark ? (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void onMark(false, '')}>Huỷ xác nhận</Button>
        ) : null}
      </section>
    );
  }

  if (task.statusType !== TaskStatusType.Done) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
        <Radio className="size-3.5 shrink-0" />
        {type} chưa air. Khi khách duyệt xong (Hoàn thành) và bài đã đăng, bấm “Xác nhận đã air” để tính KPI đợt.
      </p>
    );
  }

  if (!canMark) {
    return <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{type} đã hoàn thành nhưng chưa được xác nhận air – chưa tính KPI.</p>;
  }

  return (
    <section className="space-y-2 rounded-lg border border-primary/20 bg-accent/50 p-3">
      <h4 className="flex items-center gap-1.5 text-sm font-medium"><Radio className="size-4 text-primary" />Bài đã đăng? Xác nhận để tính KPI đợt</h4>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          type="url"
          inputMode="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="Link bài đăng (không bắt buộc) – https://…"
          className="bg-card"
        />
        <Button className="shrink-0" disabled={busy} onClick={() => void onMark(true, url.trim()).then((ok) => ok && setUrl(''))}>
          <CheckCircle2 />Xác nhận đã air
        </Button>
      </div>
    </section>
  );
}
