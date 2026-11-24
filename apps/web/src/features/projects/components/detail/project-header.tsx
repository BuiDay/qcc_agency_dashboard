import type { ApiProject, ApiProjectTeamMember } from '@/features/projects/api/projects-api';
import { AvatarStack } from '@/components/app/user-avatar';

interface ProjectHeaderProps {
  project: ApiProject;
  team: ApiProjectTeamMember[];
}

/** Tên dự án, dịch vụ, Leader và đội ngũ */
export function ProjectHeader({ project, team }: ProjectHeaderProps) {
  const leaders = team.filter((person) => project.leaderIds.includes(person.userId));
  const others = team.filter((person) => !project.leaderIds.includes(person.userId));
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {project.serviceType ? (
            <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">{project.serviceType}</span>
          ) : null}
          {project.archived ? <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">Đã lưu trữ</span> : null}
        </div>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{project.name}</h1>
      </div>
      <div className="flex items-center gap-6 text-xs text-muted-foreground">
        <div className="space-y-1.5">
          <p>Leader</p>
          <AvatarStack names={leaders.map((person) => person.name)} />
        </div>
        <div className="space-y-1.5">
          <p>Đội ngũ · {others.length}</p>
          <AvatarStack names={others.map((person) => person.name)} max={5} />
        </div>
      </div>
    </div>
  );
}
