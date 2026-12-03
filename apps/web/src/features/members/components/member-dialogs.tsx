'use client';

import { FormEvent, useState } from 'react';
import { WorkspaceRole } from '@qcc/shared';
import type { WorkspaceMember } from '@/features/members/api/members-api';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { WORKSPACE_ROLE_LABELS } from '@/lib/labels';
import type { MemberInput } from './use-members';

/** Vai trò Admin gán được trong khu nội bộ (Client dành cho cổng khách hàng sau này) */
export const ASSIGNABLE_ROLES = [
  WorkspaceRole.Admin,
  WorkspaceRole.Leader,
  WorkspaceRole.Designer,
  WorkspaceRole.Editor,
  WorkspaceRole.ContentWriter,
];

interface MemberFormDialogProps {
  /** null = tạo tài khoản mới */
  member: WorkspaceMember | null;
  isSelf: boolean;
  busy: boolean;
  onClose: () => void;
  /** Trả về '' nếu thành công, hoặc thông báo lỗi */
  onSubmit: (input: MemberInput) => Promise<string>;
}

export function MemberFormDialog({ member, isSelf, busy, onClose, onSubmit }: MemberFormDialogProps) {
  const [input, setInput] = useState<MemberInput>({
    name: member?.name ?? '',
    email: member?.email ?? '',
    password: '',
    role: member?.role ?? WorkspaceRole.Designer,
  });
  const [error, setError] = useState('');
  const set = (patch: Partial<MemberInput>) => {
    setError('');
    setInput((current) => ({ ...current, ...patch }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const message = await onSubmit(input);
    if (message) setError(message);
    else onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{member ? 'Sửa nhân sự' : 'Thêm nhân sự'}</DialogTitle>
            <DialogDescription>
              {member ? 'Tên, email và mật khẩu áp dụng cho tài khoản ở mọi workspace.' : 'Tạo tài khoản đăng nhập và gán vai trò.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="member-name">Họ tên</Label>
            <Input id="member-name" required autoFocus maxLength={120} value={input.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="member-email">Email</Label>
            <Input id="member-email" type="email" required value={input.email} onChange={(e) => set({ email: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Vai trò</Label>
            <Select value={input.role} onValueChange={(role) => set({ role: role as WorkspaceRole })} disabled={isSelf}>
              <SelectTrigger className="w-full" aria-label="Vai trò"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ASSIGNABLE_ROLES.map((role) => <SelectItem key={role} value={role}>{WORKSPACE_ROLE_LABELS[role]}</SelectItem>)}
              </SelectContent>
            </Select>
            {isSelf ? <p className="text-xs text-muted-foreground">Không thể tự đổi vai trò của chính mình.</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="member-password">{member ? 'Mật khẩu mới' : 'Mật khẩu khởi tạo'}</Label>
            <Input
              id="member-password"
              type="password"
              autoComplete="new-password"
              required={!member}
              minLength={12}
              value={input.password}
              onChange={(e) => set({ password: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              {member ? 'Để trống nếu không đổi. Ít nhất 12 ký tự.' : 'Ít nhất 12 ký tự. Gửi riêng cho nhân sự.'}
            </p>
          </div>
          {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Hủy</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Đang lưu…' : member ? 'Lưu thay đổi' : 'Tạo tài khoản'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface StatusDialogProps {
  member: WorkspaceMember;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<string>;
}

/** Xác nhận tạm ngưng / kích hoạt lại tài khoản */
export function MemberStatusDialog({ member, busy, onClose, onConfirm }: StatusDialogProps) {
  const [error, setError] = useState('');
  const disabling = member.active;
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{disabling ? 'Tạm ngưng tài khoản?' : 'Kích hoạt lại tài khoản?'}</DialogTitle>
          <DialogDescription>
            {disabling
              ? `${member.name} sẽ không đăng nhập được nữa. Task và lịch sử vẫn giữ nguyên.`
              : `${member.name} sẽ đăng nhập lại được với mật khẩu hiện tại.`}
          </DialogDescription>
        </DialogHeader>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>Hủy</Button>
          <Button
            variant={disabling ? 'destructive' : 'default'}
            disabled={busy}
            onClick={() => void onConfirm().then((message) => (message ? setError(message) : onClose()))}
          >
            {disabling ? 'Tạm ngưng' : 'Kích hoạt'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
