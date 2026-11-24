'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, UserPlus } from 'lucide-react';
import type { WorkspaceMember } from '@/features/members/api/members-api';
import type { ApiProject } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

interface ProjectTableProps {
  projects: ApiProject[];
  /** Có danh sách nhân sự (Admin) thì hiện tên Leader, không thì hiện số lượng */
  members: WorkspaceMember[];
  isAdmin: boolean;
  userId?: string;
  busy: boolean;
  onEdit: (project: ApiProject) => void;
  onAddMembers: (project: ApiProject) => void;
  onArchive: (project: ApiProject) => void;
  onRestore: (project: ApiProject) => void;
}

export function ProjectTable(props: ProjectTableProps) {
  const router = useRouter();
  const nameOf = new Map(props.members.map((person) => [person.userId, person.name]));

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)_6rem_2.5rem] gap-4 border-b bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
        <span>Dự án</span>
        <span>Dịch vụ</span>
        <span>Leader</span>
        <span className="text-right">Thành viên</span>
        <span />
      </div>
      <ul className="divide-y">
        {props.projects.map((project) => {
          const isLeader = project.leaderIds.includes(props.userId ?? '');
          const canAddMembers = !project.archived && (props.isAdmin || isLeader);
          const leaders = project.leaderIds.map((id) => nameOf.get(id)).filter(Boolean);
          const href = `/projects/${project._id}`;
          return (
            <li
              key={project._id}
              className={cn(
                'grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)_6rem_2.5rem]',
                !project.archived && 'cursor-pointer hover:bg-muted/40',
              )}
              onClick={() => !project.archived && router.push(href)}
            >
              <div className="min-w-0">
                {project.archived ? (
                  <span className="block truncate text-sm font-medium text-muted-foreground">{project.name}</span>
                ) : (
                  <Link href={href} className="block truncate text-sm font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                    {project.name}
                  </Link>
                )}
                {/* Điện thoại: gộp thông tin phụ vào một dòng */}
                <p className="truncate text-xs text-muted-foreground md:hidden">
                  {[project.serviceType, `${project.leaderIds.length} Leader`, `${project.memberIds.length} thành viên`].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className="hidden truncate text-sm text-muted-foreground md:block">{project.serviceType || '—'}</span>
              <span className="hidden truncate text-sm md:block">
                {leaders.length ? leaders.join(', ') : `${project.leaderIds.length} Leader`}
              </span>
              <span className="hidden text-right text-sm tabular-nums text-muted-foreground md:block">{project.memberIds.length}</span>
              <div className="row-span-2 flex justify-end md:row-span-1" onClick={(e) => e.stopPropagation()}>
                {props.isAdmin || canAddMembers ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-8" aria-label={`Thao tác với ${project.name}`} disabled={props.busy}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      {canAddMembers ? (
                        <DropdownMenuItem onSelect={() => props.onAddMembers(project)}><UserPlus />Thêm thành viên</DropdownMenuItem>
                      ) : null}
                      {props.isAdmin ? (
                        <>
                          <DropdownMenuItem onSelect={() => props.onEdit(project)}><Pencil />Sửa dự án</DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {project.archived ? (
                            <DropdownMenuItem onSelect={() => props.onRestore(project)}><ArchiveRestore />Khôi phục</DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem variant="destructive" onSelect={() => props.onArchive(project)}><Archive />Lưu trữ</DropdownMenuItem>
                          )}
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
