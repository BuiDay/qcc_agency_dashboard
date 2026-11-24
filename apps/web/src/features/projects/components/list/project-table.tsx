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
import { AvatarStack, colorFor } from '@/components/app/user-avatar';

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
      <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_2.5rem] gap-4 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground md:grid">
        <span>Dự án</span>
        <span>Dịch vụ</span>
        <span>Leader</span>
        <span>Thành viên</span>
        <span />
      </div>
      <ul className="divide-y">
        {props.projects.map((project) => {
          const isLeader = project.leaderIds.includes(props.userId ?? '');
          const canAddMembers = !project.archived && (props.isAdmin || isLeader);
          const leaders = project.leaderIds.map((id) => nameOf.get(id)).filter((name): name is string => Boolean(name));
          const team = project.memberIds.map((id) => nameOf.get(id)).filter((name): name is string => Boolean(name));
          const href = `/projects/${project._id}`;
          return (
            <li
              key={project._id}
              className={cn(
                'grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors md:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_2.5rem]',
                !project.archived && 'cursor-pointer hover:bg-muted/40',
              )}
              onClick={() => !project.archived && router.push(href)}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg text-sm font-semibold', colorFor(project.name), project.archived && 'grayscale')}>
                  {project.name.trim().charAt(0).toLocaleUpperCase('vi')}
                </span>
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
              </div>
              <span className="hidden md:block">
                {project.serviceType ? (
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{project.serviceType}</span>
                ) : <span className="text-sm text-muted-foreground">—</span>}
              </span>
              <span className="hidden min-w-0 items-center gap-2 md:flex">
                {leaders.length ? (
                  <>
                    <AvatarStack names={leaders} max={2} />
                    <span className="truncate text-sm">{leaders.join(', ')}</span>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">{project.leaderIds.length} Leader</span>
                )}
              </span>
              <span className="hidden md:block">
                {team.length ? <AvatarStack names={team} max={4} /> : (
                  <span className="text-sm text-muted-foreground tabular-nums">{project.memberIds.length} người</span>
                )}
              </span>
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
