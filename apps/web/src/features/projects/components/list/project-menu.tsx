'use client';

import { Archive, ArchiveRestore, MoreHorizontal, Pencil, UserPlus } from 'lucide-react';
import type { ApiProject } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export interface ProjectActions {
  isAdmin: boolean;
  userId?: string;
  busy: boolean;
  onEdit: (project: ApiProject) => void;
  onAddMembers: (project: ApiProject) => void;
  onArchive: (project: ApiProject) => void;
  onRestore: (project: ApiProject) => void;
}

/** Menu "…" của dự án: thêm thành viên (Admin/Leader), sửa / lưu trữ / khôi phục (Admin) */
export function ProjectMenu({ project, actions }: { project: ApiProject; actions: ProjectActions }) {
  const isLeader = project.leaderIds.includes(actions.userId ?? '');
  const canAddMembers = !project.archived && (actions.isAdmin || isLeader);
  if (!actions.isAdmin && !canAddMembers) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Thao tác với ${project.name}`}
          disabled={actions.busy}
          // Không mở dự án khi bấm menu
          onClick={(event) => event.stopPropagation()}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48" onClick={(event) => event.stopPropagation()}>
        {canAddMembers ? <DropdownMenuItem onSelect={() => actions.onAddMembers(project)}><UserPlus />Thêm thành viên</DropdownMenuItem> : null}
        {actions.isAdmin ? (
          <>
            <DropdownMenuItem onSelect={() => actions.onEdit(project)}><Pencil />Sửa dự án</DropdownMenuItem>
            <DropdownMenuSeparator />
            {project.archived ? (
              <DropdownMenuItem onSelect={() => actions.onRestore(project)}><ArchiveRestore />Khôi phục</DropdownMenuItem>
            ) : (
              <DropdownMenuItem variant="destructive" onSelect={() => actions.onArchive(project)}><Archive />Lưu trữ</DropdownMenuItem>
            )}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
