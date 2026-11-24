'use client';

import Link from 'next/link';
import { Archive, ArchiveRestore, ArrowUpRight, MoreHorizontal, Pencil, UserPlus } from 'lucide-react';
import type { WorkspaceMember } from '@/features/members/api/members-api';
import type { ApiProject } from '@/features/projects/api/projects-api';
import { AvatarStack, projectColor } from '@/components/app/user-avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

interface ProjectCardProps {
  project: ApiProject;
  /** userId → nhân sự (chỉ Admin có danh sách); không có thì hiện số lượng */
  memberOf: Map<string, WorkspaceMember>;
  isAdmin: boolean;
  userId?: string;
  busy: boolean;
  onEdit: () => void;
  onAddMembers: () => void;
  onArchive: () => void;
  onRestore: () => void;
}

/** Thẻ dự án: cả thẻ mở dự án, thao tác phụ trong menu "…" */
export function ProjectCard(props: ProjectCardProps) {
  const { project, memberOf } = props;
  const isLeader = project.leaderIds.includes(props.userId ?? '');
  const canAddMembers = !project.archived && (props.isAdmin || isLeader);
  const leaders = project.leaderIds.map((id) => memberOf.get(id)).filter((person): person is WorkspaceMember => Boolean(person));
  const team = project.memberIds.map((id) => memberOf.get(id)).filter((person): person is WorkspaceMember => Boolean(person));
  const href = `/projects/${project._id}`;
  const color = projectColor(project.name);

  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border bg-card p-5 shadow-card transition',
        project.archived ? 'opacity-75' : 'hover:-translate-y-0.5 hover:border-primary/30',
      )}
    >
      {/* Dải màu đầu thẻ theo màu riêng của dự án */}
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b to-transparent', project.archived ? 'from-muted' : color.band)} />
      <div className="relative flex items-start justify-between gap-3">
        <span
          className={cn(
            'grid size-11 place-items-center rounded-xl text-lg font-extrabold',
            'shadow-sm',
            project.archived ? 'bg-muted text-muted-foreground' : color.tile,
          )}
        >
          {project.name.trim().charAt(0).toLocaleUpperCase('vi')}
        </span>
        <div className="relative z-10 flex items-center gap-1">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold',
              project.archived ? 'bg-muted text-muted-foreground' : 'bg-white/80 text-emerald-700',
            )}
          >
            <span className={cn('size-1.5 rounded-full', project.archived ? 'bg-muted-foreground' : 'bg-success')} />
            {project.archived ? 'Đã lưu trữ' : 'Đang hoạt động'}
          </span>
          {props.isAdmin || canAddMembers ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" aria-label={`Thao tác với ${project.name}`} disabled={props.busy}>
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {canAddMembers ? <DropdownMenuItem onSelect={props.onAddMembers}><UserPlus />Thêm thành viên</DropdownMenuItem> : null}
                {props.isAdmin ? (
                  <>
                    <DropdownMenuItem onSelect={props.onEdit}><Pencil />Sửa dự án</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {project.archived ? (
                      <DropdownMenuItem onSelect={props.onRestore}><ArchiveRestore />Khôi phục</DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem variant="destructive" onSelect={props.onArchive}><Archive />Lưu trữ</DropdownMenuItem>
                    )}
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      {project.serviceType ? (
        <span className="relative mt-4 w-fit rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-bold text-foreground/70 ring-1 ring-border">{project.serviceType}</span>
      ) : null}
      <h2 className="relative mt-2 line-clamp-2 text-lg leading-snug font-extrabold tracking-tight">
        {project.archived ? (
          project.name
        ) : (
          // Link phủ cả thẻ
          <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl after:content-['']">{project.name}</Link>
        )}
      </h2>

      {/* Đẩy phần chân xuống đáy để các thẻ trong hàng thẳng nhau */}
      <div className="min-h-5 flex-1" />
      <div className="flex items-end justify-between gap-3 border-t pt-4">
        <div className="flex gap-5 text-xs text-muted-foreground">
          <div className="space-y-1.5">
            <p>Leader</p>
            {leaders.length ? <AvatarStack people={leaders} max={3} /> : <p className="font-bold text-foreground">{project.leaderIds.length}</p>}
          </div>
          <div className="space-y-1.5">
            <p>Thành viên</p>
            {team.length ? <AvatarStack people={team} max={4} /> : <p className="font-bold text-foreground">{project.memberIds.length}</p>}
          </div>
        </div>
        {!project.archived ? (
          <span className="inline-flex items-center gap-1 text-sm font-bold text-primary">
            Mở dự án
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        ) : null}
      </div>
    </article>
  );
}
