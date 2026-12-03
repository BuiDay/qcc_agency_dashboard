'use client';

import { FormEvent, useEffect, useState } from 'react';
import { WorkspaceRole } from '@qcc/shared';
import type { WorkspaceMember } from '@/features/members/api/members-api';
import { ApiProject, listAvailableMembers } from '@/features/projects/api/projects-api';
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
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/errors';
import { MemberPicker } from './member-picker';
import type { ProjectInput } from './use-projects';

/** Nhân sự làm việc trong dự án: không phải Admin/Client */
const isStaff = (person: WorkspaceMember) => person.role !== WorkspaceRole.Admin && person.role !== WorkspaceRole.Client;

interface ProjectFormDialogProps {
  /** null = tạo mới */
  project: ApiProject | null;
  open: boolean;
  members: WorkspaceMember[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: ProjectInput) => Promise<boolean>;
}

/** Tạo / sửa dự án (Admin): tên, dịch vụ, Leader, thành viên (khi tạo), người giám sát */
export function ProjectFormDialog({ project, open, members, busy, onOpenChange, onSubmit }: ProjectFormDialogProps) {
  const [input, setInput] = useState<ProjectInput>(() => ({
    name: project?.name ?? '',
    serviceType: project?.serviceType ?? '',
    leaderIds: project?.leaderIds ?? [],
    memberIds: [],
    supervisorIds: project?.supervisorIds ?? [],
  }));
  const set = (patch: Partial<ProjectInput>) => setInput((current) => ({ ...current, ...patch }));
  const staff = members.filter(isStaff);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onSubmit(input)) onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{project ? 'Sửa dự án' : 'Tạo dự án mới'}</DialogTitle>
            <DialogDescription>
              {project ? 'Đổi thông tin, Leader và người giám sát.' : 'Leader được gán sẽ phụ trách dự án và thêm thành viên.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="project-name">Tên dự án<span className="text-danger">*</span></Label>
              <Input id="project-name" required autoFocus maxLength={160} value={input.name} onChange={(e) => set({ name: e.target.value })} placeholder="VD: Social tháng 12 – Cà phê Mộc" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="project-service">Loại dịch vụ</Label>
              <Input id="project-service" maxLength={100} value={input.serviceType} onChange={(e) => set({ serviceType: e.target.value })} placeholder="Social, Ads, Video, SEO…" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Leader dự án<span className="text-danger">*</span></Label>
            <MemberPicker people={staff} selected={input.leaderIds} onChange={(leaderIds) => set({ leaderIds })} />
          </div>
          {!project ? (
            <div className="space-y-1.5">
              <Label>Thành viên</Label>
              <MemberPicker
                people={staff.filter((person) => !input.leaderIds.includes(person.userId))}
                selected={input.memberIds}
                onChange={(memberIds) => set({ memberIds })}
              />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label>Người giám sát (Admin)</Label>
            <MemberPicker
              people={members.filter((person) => person.role === WorkspaceRole.Admin)}
              selected={input.supervisorIds}
              onChange={(supervisorIds) => set({ supervisorIds })}
              showEmail
            />
            <p className="text-xs text-muted-foreground">Chỉ ghi nhận người theo dõi, không thay đổi quyền Admin.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Hủy</Button>
            <Button type="submit" disabled={busy || !input.name.trim() || !input.leaderIds.length}>
              {busy ? 'Đang lưu…' : project ? 'Lưu thay đổi' : 'Tạo dự án'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface AddMembersDialogProps {
  project: ApiProject;
  open: boolean;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (memberIds: string[]) => Promise<boolean>;
}

/** Thêm thành viên vào dự án (Admin, Leader dự án). Danh sách lấy từ API riêng nên Leader cũng dùng được. */
export function AddMembersDialog({ project, open, busy, onOpenChange, onSubmit }: AddMembersDialogProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [candidates, setCandidates] = useState<WorkspaceMember[] | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!open) return;
    setCandidates(null);
    setLoadError('');
    listAvailableMembers(project._id)
      .then((people) => setCandidates(people.map((person) => ({ ...person, id: person.userId, active: true }))))
      .catch((error) => setLoadError(getErrorMessage(error)));
  }, [open, project._id]);

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Thêm thành viên</DialogTitle>
          <DialogDescription>{project.name}</DialogDescription>
        </DialogHeader>
        {loadError ? (
          <p className="text-sm text-danger">{loadError}</p>
        ) : candidates ? (
          <MemberPicker people={candidates} selected={selected} onChange={setSelected} emptyText="Mọi nhân sự đã ở trong dự án." />
        ) : (
          <Skeleton className="h-32 w-full" />
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Hủy</Button>
          <Button
            disabled={busy || !selected.length}
            onClick={() => void onSubmit(selected).then((ok) => ok && onOpenChange(false))}
          >
            Thêm {selected.length ? `${selected.length} người` : 'thành viên'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
