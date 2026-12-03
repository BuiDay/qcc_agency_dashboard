'use client';

import { useMemo } from 'react';
import { FolderOpen } from 'lucide-react';
import { addProjectAttachment, listProjectAttachments, removeProjectAttachment } from '@/features/projects/api/projects-api';
import { AttachmentSource, TaskAttachments } from '@/features/tasks/components/task-attachments';
import type { ProjectDetail } from './use-project-detail';

/** Tài liệu chung của dự án (brand guideline, brief tổng, thư mục Drive…): mọi người xem, Leader/Admin thêm & gỡ */
export function ProjectDocuments({ projectId, detail }: { projectId: string; detail: ProjectDetail }) {
  const canManage = detail.isAdmin || detail.isProjectLeader;
  const source = useMemo<AttachmentSource>(
    () => ({
      key: `project:${projectId}`,
      list: () => listProjectAttachments(projectId),
      add: (input) => addProjectAttachment(projectId, input),
      remove: (attachmentId) => removeProjectAttachment(projectId, attachmentId),
    }),
    [projectId],
  );
  return (
    <section aria-label="Tài liệu dự án" className="rounded-2xl border bg-card px-5 py-4 shadow-card">
      <div className="mb-1 flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-lg bg-highlight text-highlight-foreground"><FolderOpen className="size-4" /></span>
        <div>
          <h2 className="text-sm font-bold">Tài liệu dự án</h2>
          <p className="text-xs text-muted-foreground">Brand guideline, brief tổng, thư mục Drive… dùng chung cho mọi task của dự án.</p>
        </div>
      </div>
      <TaskAttachments source={source} title="Link tài liệu" canAdd={canManage} canRemove={() => canManage} />
    </section>
  );
}
