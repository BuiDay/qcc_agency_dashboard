'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import type { WorkspaceMember } from '@/features/members/api/members-api';
import type { ApiProject } from '@/features/projects/api/projects-api';
import { AvatarStack, projectColor } from '@/components/app/user-avatar';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ProjectActions, ProjectMenu } from './project-menu';

interface ViewProps {
  projects: ApiProject[];
  /** userId → nhân sự (Admin có danh sách); không có thì hiện số lượng */
  memberOf: Map<string, WorkspaceMember>;
  actions: ProjectActions;
}

function people(ids: string[], memberOf: Map<string, WorkspaceMember>) {
  return ids.map((id) => memberOf.get(id)).filter((person): person is WorkspaceMember => Boolean(person));
}

function Tile({ project, size = 'md' }: { project: ApiProject; size?: 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center font-extrabold shadow-sm',
        size === 'lg' ? 'size-12 rounded-xl text-xl' : 'size-10 rounded-xl text-base',
        project.archived ? 'bg-muted text-muted-foreground shadow-none' : projectColor(project.name).tile,
      )}
    >
      {project.name.trim().charAt(0).toLocaleUpperCase('vi')}
    </span>
  );
}

function StatusPill({ archived }: { archived: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap',
        archived ? 'bg-muted text-muted-foreground' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
      )}
    >
      <span className={cn('size-1.5 rounded-full', archived ? 'bg-muted-foreground' : 'bg-emerald-500')} />
      {archived ? 'Đã lưu trữ' : 'Đang hoạt động'}
    </span>
  );
}

function Team({ ids, memberOf, max }: { ids: string[]; memberOf: Map<string, WorkspaceMember>; max: number }) {
  const list = people(ids, memberOf);
  return list.length ? (
    <AvatarStack people={list} max={max} />
  ) : (
    <span className="text-sm font-semibold tabular-nums">{ids.length} người</span>
  );
}

/** Dạng danh sách (mặc định): mỗi dự án 1 hàng, bấm cả hàng để mở */
export function ProjectList({ projects, memberOf, actions }: ViewProps) {
  const router = useRouter();
  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-card">
      <div className="hidden grid-cols-[minmax(0,2.4fr)_minmax(0,1.4fr)_minmax(0,1fr)_8.5rem_6.5rem] items-center gap-4 border-b bg-muted/60 px-5 py-2.5 text-xs font-bold text-muted-foreground lg:grid">
        <span>Dự án</span>
        <span>Leader</span>
        <span>Thành viên</span>
        <span>Trạng thái</span>
        <span />
      </div>
      <ul className="divide-y">
        {projects.map((project) => {
          const href = `/projects/${project._id}`;
          const leaders = people(project.leaderIds, memberOf);
          const open = () => !project.archived && router.push(href);
          return (
            <li
              key={project._id}
              onClick={open}
              className={cn(
                'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-5 py-4 transition-colors lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1.4fr)_minmax(0,1fr)_8.5rem_6.5rem]',
                !project.archived && 'cursor-pointer hover:bg-accent/40',
              )}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <Tile project={project} />
                <div className="min-w-0">
                  {project.archived ? (
                    <p className="truncate font-bold text-muted-foreground">{project.name}</p>
                  ) : (
                    <Link href={href} className="block truncate font-bold hover:text-primary" onClick={(event) => event.stopPropagation()}>
                      {project.name}
                    </Link>
                  )}
                  <p className="truncate text-xs text-muted-foreground">
                    {project.serviceType || 'Chưa phân loại dịch vụ'}
                    <span className="lg:hidden"> · {project.leaderIds.length} Leader · {project.memberIds.length} thành viên</span>
                  </p>
                </div>
              </div>

              <div className="hidden min-w-0 items-center gap-2 lg:flex">
                {leaders.length ? (
                  <>
                    <AvatarStack people={leaders} max={2} />
                    <span className="truncate text-sm font-medium">{leaders.map((person) => person.name).join(', ')}</span>
                  </>
                ) : (
                  <span className="text-sm font-semibold">{project.leaderIds.length} Leader</span>
                )}
              </div>
              <div className="hidden lg:block"><Team ids={project.memberIds} memberOf={memberOf} max={4} /></div>
              <div className="hidden lg:block"><StatusPill archived={project.archived} /></div>

              <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                {!project.archived ? (
                  <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex">
                    <Link href={href}>Mở<ArrowRight /></Link>
                  </Button>
                ) : null}
                <ProjectMenu project={project} actions={actions} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Dạng lưới thẻ: bấm cả thẻ để mở */
export function ProjectGrid({ projects, memberOf, actions }: ViewProps) {
  const router = useRouter();
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {projects.map((project) => {
        const href = `/projects/${project._id}`;
        const leaders = people(project.leaderIds, memberOf);
        return (
          <article
            key={project._id}
            onClick={() => !project.archived && router.push(href)}
            className={cn(
              'flex flex-col rounded-2xl border bg-card p-5 shadow-card transition',
              project.archived ? 'opacity-75' : 'cursor-pointer hover:-translate-y-0.5 hover:border-primary/30',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <Tile project={project} size="lg" />
              <div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
                <StatusPill archived={project.archived} />
                <ProjectMenu project={project} actions={actions} />
              </div>
            </div>
            <p className="mt-4 text-xs font-bold text-muted-foreground">{project.serviceType || 'Chưa phân loại dịch vụ'}</p>
            {project.archived ? (
              <h2 className="mt-1 line-clamp-2 text-lg leading-snug font-extrabold tracking-tight">{project.name}</h2>
            ) : (
              <Link href={href} onClick={(event) => event.stopPropagation()} className="mt-1 line-clamp-2 text-lg leading-snug font-extrabold tracking-tight hover:text-primary">
                {project.name}
              </Link>
            )}
            <div className="min-h-5 flex-1" />
            <div className="flex items-end justify-between gap-3 border-t pt-4">
              <div className="flex gap-5 text-xs text-muted-foreground">
                <div className="space-y-1.5">
                  <p>Leader</p>
                  {leaders.length ? <AvatarStack people={leaders} max={3} /> : <p className="font-bold text-foreground">{project.leaderIds.length}</p>}
                </div>
                <div className="space-y-1.5">
                  <p>Thành viên</p>
                  <Team ids={project.memberIds} memberOf={memberOf} max={4} />
                </div>
              </div>
              {!project.archived ? (
                <span className="inline-flex items-center gap-1 text-sm font-bold text-primary">Mở dự án<ArrowRight className="size-4" /></span>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
