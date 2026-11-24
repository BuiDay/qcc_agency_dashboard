import type { ApiProject, ApiProjectTeamMember } from '@/features/projects/api/projects-api';
import { PageHeader } from '@/components/app/page-header';
import { AvatarStack, projectColor } from '@/components/app/user-avatar';
import { cn } from '@/lib/utils';

interface ProjectHeaderProps {
  project: ApiProject;
  team: ApiProjectTeamMember[];
  actions?: React.ReactNode;
}

/** Đầu trang dự án: ô chữ xanh lá, dịch vụ, tên, Leader + đội ngũ */
export function ProjectHeader({ project, team, actions }: ProjectHeaderProps) {
  const leaders = team.filter((person) => project.leaderIds.includes(person.userId));
  const others = team.filter((person) => !project.leaderIds.includes(person.userId));
  return (
    <PageHeader
      back={{ href: '/projects', label: 'Danh sách dự án' }}
      leading={
        <span className={cn('hidden size-14 shrink-0 place-items-center rounded-2xl text-2xl font-extrabold shadow-sm sm:grid', projectColor(project.name).tile)}>
          {project.name.trim().charAt(0).toLocaleUpperCase('vi')}
        </span>
      }
      eyebrow={project.serviceType || 'Dự án agency'}
      title={project.name}
      description={
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-2">
            <AvatarStack names={leaders.map((person) => person.name)} size="xs" />
            {leaders.length} Leader
          </span>
          <span className="inline-flex items-center gap-2">
            <AvatarStack names={others.map((person) => person.name)} max={5} size="xs" />
            {others.length} thành viên
          </span>
          {project.archived ? <span className="rounded-md bg-muted px-2 py-0.5 text-xs">Đã lưu trữ</span> : null}
        </span>
      }
      actions={actions}
    />
  );
}
