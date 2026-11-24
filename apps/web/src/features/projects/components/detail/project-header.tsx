import Link from 'next/link';
import { ChevronLeft, Plus } from 'lucide-react';
import type { ApiProject } from '@/features/projects/api/projects-api';
import { Button } from '@/components/ui/button';

interface ProjectHeaderProps {
  project: ApiProject;
  leaderCount: number;
  memberCount: number;
  /** Hiện nút "Tạo task" (Admin/Leader, đợt đang thực hiện) */
  onCreateTask?: () => void;
}

export function ProjectHeader({ project, leaderCount, memberCount, onCreateTask }: ProjectHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <Link
          href="/projects"
          className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-3.5" />
          Dự án
        </Link>
        <h1 className="truncate text-xl font-semibold tracking-tight">{project.name}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {[project.serviceType, `${leaderCount} Leader`, `${memberCount} thành viên`].filter(Boolean).join(' · ')}
          {project.archived ? ' · Đã lưu trữ' : ''}
        </p>
      </div>
      {onCreateTask ? (
        <Button onClick={onCreateTask}>
          <Plus />
          Tạo task
        </Button>
      ) : null}
    </header>
  );
}
