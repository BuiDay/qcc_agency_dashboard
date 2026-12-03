'use client';

import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { isOverdue } from '@/features/tasks/components/task-status';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { dueDateToIso, formatDate, formatDateKey, toDateKey, todayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';

/** reschedule: dời hạn · accept: nhận việc kèm dời hạn · reassign: Leader dời hạn task bị báo bận rồi giao lại */
export type RescheduleMode = 'reschedule' | 'accept' | 'reassign';

interface RescheduleButtonProps {
  task: ApiTask;
  mode?: RescheduleMode;
  /** true = người thực hiện XIN dời (bắt buộc lý do, chờ Leader/Admin duyệt); false = Leader/Admin đổi ngay */
  asRequest: boolean;
  /** Leader dời hạn task đã quá hạn ở dự án có giám sát → chờ người giám sát xác nhận */
  needsSupervisor?: boolean;
  /** Ngày nghiệm thu của đợt (YYYY-MM-DD): hạn mới không được vượt */
  maxDateKey?: string;
  busy: boolean;
  size?: 'sm' | 'xs';
  className?: string;
  onConfirm: (dueDateIso: string, reason: string) => Promise<boolean>;
}

const COPY: Record<RescheduleMode | 'request' | 'supervisor', { title: string; description: string; action: string }> = {
  supervisor: {
    title: 'Dời deadline – cần người giám sát xác nhận',
    description: 'Task đã quá hạn: deadline mới chỉ áp dụng khi người giám sát dự án xác nhận. Chưa xác nhận thì vẫn tính trễ.',
    action: 'Gửi giám sát xác nhận',
  },
  reschedule: {
    title: 'Dời deadline',
    description: 'Deadline đổi ngay, được ghi vào lịch sử và báo cho người thực hiện. Không tính trễ theo hạn cũ.',
    action: 'Dời deadline',
  },
  request: {
    title: 'Xin dời deadline',
    description: 'Leader/Admin sẽ duyệt. Được duyệt thì không tính trễ; bị từ chối thì giữ hạn cũ. Trong lúc chờ, hạn hiện tại vẫn áp dụng.',
    action: 'Gửi yêu cầu',
  },
  accept: {
    title: 'Nhận việc & xin dời deadline',
    description: 'Bạn tiếp nhận task ngay; deadline mới chờ Leader/Admin duyệt (duyệt thì không tính trễ).',
    action: 'Nhận & gửi yêu cầu',
  },
  reassign: {
    title: 'Dời deadline & giao lại',
    description: 'Deadline đổi ngay, task quay về chờ người thực hiện tiếp nhận lại. Lịch sử vẫn được giữ.',
    action: 'Dời & giao lại',
  },
};

/** Nút + hộp thoại dời / xin dời deadline. Task quá hạn → nút đỏ "Trễ deadline – xin dời hạn". */
export function RescheduleButton({ task, mode = 'reschedule', asRequest, needsSupervisor = false, maxDateKey, busy, size = 'sm', className, onConfirm }: RescheduleButtonProps) {
  const [open, setOpen] = useState(false);
  const [dateKey, setDateKey] = useState('');
  const [reason, setReason] = useState('');
  const overdue = mode === 'reschedule' && isOverdue(task);
  const copy = COPY[mode === 'reschedule' ? (asRequest ? 'request' : needsSupervisor ? 'supervisor' : 'reschedule') : mode];
  const requireReason = asRequest;
  const minKey = todayKey();
  const sameDate = dateKey !== '' && dateKey === toDateKey(task.dueDate);
  const outOfRange = dateKey !== '' && (dateKey < minKey || (maxDateKey ? dateKey > maxDateKey : false));
  const invalid = !dateKey || sameDate || outOfRange || (requireReason && !reason.trim());

  function openDialog() {
    setDateKey('');
    setReason('');
    setOpen(true);
  }

  async function confirm() {
    const iso = dueDateToIso(dateKey);
    if (!iso || invalid) return;
    if (await onConfirm(iso, reason.trim())) setOpen(false);
  }

  const verb = asRequest ? 'xin dời' : 'dời';
  const label =
    mode === 'accept'
      ? 'Nhận & xin dời deadline'
      : mode === 'reassign'
        ? 'Dời deadline & giao lại'
        : overdue
          ? `Trễ deadline – ${verb} hạn`
          : asRequest ? 'Xin dời deadline' : 'Dời deadline';

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant={overdue ? 'destructive' : mode === 'reassign' ? 'default' : 'outline'}
        className={cn(size === 'xs' && 'h-7 px-2.5 text-xs', className)}
        disabled={busy}
        onClick={openDialog}
      >
        <CalendarClock />
        {label}
      </Button>

      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-foreground">{task.title}</span> · {copy.description}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Deadline hiện tại</Label>
                <p className={cn('flex h-9 items-center rounded-md bg-muted px-3 text-sm', overdue && 'font-semibold text-danger')}>
                  {formatDate(task.dueDate, 'Chưa đặt')}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reschedule-date">Deadline mới</Label>
                <Input
                  id="reschedule-date"
                  type="date"
                  value={dateKey}
                  min={minKey}
                  max={maxDateKey}
                  onChange={(event) => setDateKey(event.target.value)}
                />
              </div>
            </div>
            {sameDate ? <p className="text-xs text-danger">Deadline mới trùng deadline hiện tại.</p> : null}
            {outOfRange ? (
              <p className="text-xs text-danger">
                Chọn từ hôm nay{maxDateKey ? ` đến ${formatDateKey(maxDateKey)} (ngày nghiệm thu đợt)` : ''}. Cần lâu hơn thì Leader xin gia hạn đợt.
              </p>
            ) : maxDateKey ? (
              <p className="text-xs text-muted-foreground">Hạn mới tối đa {formatDateKey(maxDateKey)} – ngày nghiệm thu của đợt.</p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="reschedule-reason">Lý do{requireReason ? ' (Leader dựa vào đây để duyệt)' : ' (không bắt buộc)'}</Label>
              <Textarea
                id="reschedule-reason"
                rows={3}
                maxLength={1000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="VD: Khách gửi ảnh sản phẩm trễ 2 ngày…"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Hủy</Button>
            <Button disabled={busy || invalid} onClick={() => void confirm()}>{copy.action}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
