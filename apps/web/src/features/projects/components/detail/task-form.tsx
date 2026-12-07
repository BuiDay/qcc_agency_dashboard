'use client';

import { FormEvent, useState } from 'react';
import { CONTENT_TYPE_LABELS, ContentType, ProjectRole, TaskType } from '@qcc/shared';
import { Link2, X } from 'lucide-react';
import type { ApiProjectCycle, ApiProjectTeamMember } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { RichTextEditor } from '@/components/app/rich-text/rich-text-editor';
import { fileUrl, uploadFile } from '@/features/files/api/files-api';
import { toDateKey } from '@/lib/dates';
import { TASK_TYPE_LABELS } from '@/features/tasks/components/task-status';
import { extractUrls } from '@/features/tasks/components/task-attachments';
import { ROLE_STYLES } from '@/components/app/role';
import { WORKSPACE_ROLE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { TaskDraft } from './use-project-detail';
import { CONTENT_TYPE_ICONS } from './cycle-kpi';

interface TaskFormProps {
  mode: 'create' | 'edit';
  initial: TaskDraft;
  members: ApiProjectTeamMember[];
  /** Đợt đang thực hiện: giới hạn ngày chọn */
  cycle: ApiProjectCycle | null;
  saving: boolean;
  /** Lý do khoá ô deadline (task quá hạn cần giám sát / đang có yêu cầu dời); null = sửa được */
  dueDateLock?: string | null;
  linkedTaskTitle: (taskId: string) => string;
  /** Ảnh chèn trong mô tả: sửa task → gắn vào task; tạo mới → gắn vào dự án */
  uploadTarget: { taskId?: string; projectId?: string };
  onSubmit: (draft: TaskDraft) => void;
  onCancel: () => void;
}

/** Giá trị đại diện "Leader duyệt" trong Select (Select không nhận chuỗi rỗng) */
const LEADER_REVIEW = '__leader__';

export function TaskForm({ mode, initial, members, cycle, saving, dueDateLock, linkedTaskTitle, uploadTarget, onSubmit, onCancel }: TaskFormProps) {
  const [draft, setDraft] = useState(initial);
  const set = (patch: Partial<TaskDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const minDate = cycle ? toDateKey(cycle.startDate) : undefined;
  const maxDate = cycle ? toDateKey(cycle.acceptanceDueDate) : undefined;
  const collaborators = members.filter((person) => person.active && person.userId !== draft.ownerId);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit(draft);
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {mode === 'create' && draft.previousTaskId ? (
          <div className="flex items-center gap-2 rounded-md bg-accent px-3 py-2 text-xs text-accent-foreground">
            <Link2 className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1">
              Task tiếp theo của <strong>{linkedTaskTitle(draft.previousTaskId)}</strong>
            </span>
            <Button type="button" variant="ghost" size="icon" className="size-6" aria-label="Bỏ liên kết" onClick={() => set({ previousTaskId: '' })}>
              <X />
            </Button>
          </div>
        ) : null}

        <Field label="Tên task" htmlFor="task-title" required>
          <Input
            id="task-title"
            autoFocus
            required
            maxLength={200}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="VD: Thiết kế 3 ảnh bài ra mắt menu"
          />
        </Field>

        <Field label="Mô tả / brief" htmlFor="task-description">
          <RichTextEditor
            id="task-description"
            value={draft.description}
            onChange={(description) => set({ description })}
            placeholder="Mục tiêu, yêu cầu, tài liệu tham khảo… Dán hoặc kéo thả ảnh vào đây."
            onUploadImage={async (file) => fileUrl((await uploadFile(file, { ...uploadTarget, inline: true }))._id)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Người phụ trách" required>
            <Select value={draft.ownerId} onValueChange={(ownerId) => set({ ownerId, ...(ownerId === draft.reviewerId ? { reviewerId: '' } : {}) })}>
              <SelectTrigger className="w-full" aria-label="Người phụ trách">
                <SelectValue placeholder={members.some((p) => p.active) ? 'Chọn người' : 'Chưa có thành viên'} />
              </SelectTrigger>
              <SelectContent>
                <MemberOptions members={members} isDisabled={(person) => !person.active && person.userId !== draft.ownerId} />
              </SelectContent>
            </Select>
          </Field>
          <Field label="Người duyệt">
            <Select
              value={draft.reviewerId || LEADER_REVIEW}
              onValueChange={(value) => set({ reviewerId: value === LEADER_REVIEW ? '' : value })}
            >
              <SelectTrigger className="w-full" aria-label="Người duyệt"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={LEADER_REVIEW}>
                  <span className={cn('size-2 rounded-full', ROLE_STYLES.leader.dot)} />
                  Leader dự án duyệt
                </SelectItem>
                <MemberOptions members={members.filter((person) => person.active && person.userId !== draft.ownerId)} />
              </SelectContent>
            </Select>
          </Field>
          <Field label="Loại task">
            <Select
              value={draft.taskType}
              onValueChange={(value) =>
                set({
                  taskType: value as TaskType,
                  airAt: value === TaskType.Publication ? draft.airAt : '',
                  contentType: value === TaskType.Publication ? draft.contentType : '',
                })
              }
            >
              <SelectTrigger className="w-full" aria-label="Loại task"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.values(TaskType).map((type) => (
                  <SelectItem key={type} value={type}>{TASK_TYPE_LABELS[type]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Hạn hoàn thành" htmlFor="task-due">
            <Input
              id="task-due"
              type="date"
              min={minDate}
              max={maxDate}
              value={draft.dueDate}
              disabled={Boolean(dueDateLock)}
              onChange={(e) => set({ dueDate: e.target.value })}
            />
            {dueDateLock ? <p className="text-xs text-muted-foreground">{dueDateLock}</p> : null}
          </Field>
          {draft.taskType === TaskType.Publication ? (
            <Field label="Loại nội dung (tính KPI đợt)" required>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Loại nội dung">
                {Object.values(ContentType).map((type) => {
                  const Icon = CONTENT_TYPE_ICONS[type];
                  const selected = draft.contentType === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => set({ contentType: type })}
                      className={cn(
                        'flex h-9 items-center justify-center gap-1.5 rounded-md border text-sm font-semibold transition',
                        selected ? 'border-primary bg-primary text-primary-foreground shadow-primary' : 'bg-card hover:bg-accent',
                      )}
                    >
                      <Icon className="size-4" />{CONTENT_TYPE_LABELS[type]}
                    </button>
                  );
                })}
              </div>
            </Field>
          ) : null}
          {draft.taskType === TaskType.Publication ? (
            <Field label="Ngày giờ air" htmlFor="task-air" required>
              <Input
                id="task-air"
                type="datetime-local"
                required
                min={minDate ? `${minDate}T00:00` : undefined}
                max={maxDate ? `${maxDate}T23:59` : undefined}
                value={draft.airAt}
                onChange={(e) => set({ airAt: e.target.value })}
              />
            </Field>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">Hạn và ngày air phải nằm trong thời gian của đợt đang mở.</p>

        {mode === 'create' ? (
          <Field label="Link tài liệu (brief, Drive, Docs, Sheets…)" htmlFor="task-links">
            <Textarea
              id="task-links"
              rows={2}
              value={draft.links}
              onChange={(e) => set({ links: e.target.value })}
              placeholder="Dán link, mỗi link một dòng – có thể thêm sau trong chi tiết task"
            />
            {extractUrls(draft.links).length ? (
              <p className="text-xs text-muted-foreground">Sẽ đính kèm {extractUrls(draft.links).length} link.</p>
            ) : null}
          </Field>
        ) : null}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Người phối hợp</legend>
          {collaborators.length ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {collaborators.map((person) => (
                <label key={person.userId} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={draft.collaboratorIds.includes(person.userId)}
                    onCheckedChange={(checked) =>
                      set({
                        collaboratorIds: checked
                          ? [...draft.collaboratorIds, person.userId]
                          : draft.collaboratorIds.filter((id) => id !== person.userId),
                      })
                    }
                  />
                  <span className={cn('size-2 rounded-full', ROLE_STYLES[person.role].dot)} />
                  {person.name}
                  {person.projectRole === ProjectRole.Supervisor ? <span className="text-xs text-muted-foreground">Giám sát</span> : null}
                </label>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Chưa có thành viên khác trong dự án.</p>
          )}
        </fieldset>
      </div>

      <footer className="flex justify-end gap-2 border-t px-5 py-3">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Hủy</Button>
        <Button type="submit" disabled={saving || !draft.title.trim() || !draft.ownerId}>
          {saving ? 'Đang lưu…' : mode === 'create' ? 'Tạo task' : 'Lưu thay đổi'}
        </Button>
      </footer>
    </form>
  );
}

function Field({ label, htmlFor, required, children }: { label: string; htmlFor?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>
        {label}
        {required ? <span className="text-danger">*</span> : null}
      </Label>
      {children}
    </div>
  );
}

const PROJECT_ROLE_GROUPS: { role: ProjectRole; label: string }[] = [
  { role: ProjectRole.Leader, label: 'Leader dự án' },
  { role: ProjectRole.Member, label: 'Thành viên' },
  { role: ProjectRole.Supervisor, label: 'Người giám sát' },
];

/** Danh sách người trong dự án, nhóm theo vai trò trong dự án (màu chấm = vai trò workspace) */
function MemberOptions({ members, isDisabled }: { members: ApiProjectTeamMember[]; isDisabled?: (person: ApiProjectTeamMember) => boolean }) {
  return PROJECT_ROLE_GROUPS.map((group) => {
    const people = members.filter((person) => (person.projectRole ?? ProjectRole.Member) === group.role);
    if (!people.length) return null;
    return (
      <SelectGroup key={group.role}>
        <SelectLabel className="text-[11px] font-bold tracking-wide uppercase">{group.label}</SelectLabel>
        {people.map((person) => (
          <SelectItem key={person.userId} value={person.userId} disabled={isDisabled?.(person)}>
            <span className={cn('size-2 rounded-full', ROLE_STYLES[person.role].dot)} />
            {person.name}
            <span className="text-xs text-muted-foreground">{WORKSPACE_ROLE_LABELS[person.role]}{person.active ? '' : ' · ngưng hoạt động'}</span>
          </SelectItem>
        ))}
      </SelectGroup>
    );
  });
}
