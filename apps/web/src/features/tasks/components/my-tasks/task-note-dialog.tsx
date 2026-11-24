'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

interface TaskNoteDialogProps {
  mode: 'decline' | 'submit';
  taskTitle: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (note: string) => Promise<boolean>;
}

const COPY = {
  decline: { title: 'Báo bận', description: 'Leader sẽ nhận thông báo kèm lý do để giao lại task.', placeholder: 'VD: Đang làm 3 video gấp cho dự án khác đến thứ Sáu…', action: 'Gửi báo bận', required: true },
  submit: { title: 'Nộp duyệt', description: 'Task chuyển sang Duyệt nội bộ, Leader sẽ được báo.', placeholder: 'Ghi chú cho Leader: phần đã làm, link file… (không bắt buộc)', action: 'Nộp duyệt', required: false },
};

/** Hộp thoại nhập lý do báo bận / ghi chú nộp duyệt */
export function TaskNoteDialog({ mode, taskTitle, busy, onClose, onConfirm }: TaskNoteDialogProps) {
  const [note, setNote] = useState('');
  const copy = COPY[mode];
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">{taskTitle}</span> · {copy.description}
          </DialogDescription>
        </DialogHeader>
        <Textarea autoFocus rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder={copy.placeholder} />
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button
            disabled={busy || (copy.required && !note.trim())}
            onClick={() => void onConfirm(note.trim()).then((ok) => ok && onClose())}
          >
            {copy.action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
