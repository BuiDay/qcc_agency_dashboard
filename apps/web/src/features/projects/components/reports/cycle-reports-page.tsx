'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ProjectCycleStatus, WorkspaceRole } from '@qcc/shared';
import { FileBarChart, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/features/auth/auth-provider';
import {
  ApiProject,
  ApiProjectCycle,
  ApiProjectTeamMember,
  getProject,
  getProjectCycles,
  getProjectTeam,
} from '@/features/projects/api/projects-api';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/errors';
import { CycleReportCard } from './cycle-report-card';

/** Báo cáo các đợt đã nghiệm thu của dự án – chỉ Admin (có số liệu theo từng người) */
export function CycleReportsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { member, user } = useAuth();
  const isAdmin = member?.role === WorkspaceRole.Admin;
  const [project, setProject] = useState<ApiProject | null>(null);
  const [cycles, setCycles] = useState<ApiProjectCycle[]>([]);
  const [team, setTeam] = useState<ApiProjectTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projectData, projectCycles, projectTeam] = await Promise.all([
        getProject(projectId),
        getProjectCycles(projectId),
        getProjectTeam(projectId),
      ]);
      setProject(projectData);
      setCycles(projectCycles.filter((cycle) => cycle.status === ProjectCycleStatus.Accepted));
      setTeam(projectTeam);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  const memberName = (userId: string) =>
    team.find((person) => person.userId === userId)?.name ?? (userId === user?.id ? user.name : 'Thành viên dự án');

  const memberRole = (userId: string) => team.find((person) => person.userId === userId)?.role ?? null;

  return (
      <PageBody>
        {!isAdmin ? (
          <EmptyState icon={ShieldAlert} title="Chỉ Admin xem được báo cáo nghiệm thu" description="Báo cáo có số liệu theo từng người phụ trách." />
        ) : (
          <>
            <PageHeader
              back={{ href: `/projects/${projectId}`, label: project?.name ?? 'Chi tiết dự án' }}
              eyebrow="Báo cáo dự án"
              title="Báo cáo nghiệm thu"
              description={project ? `${project.name} · ${cycles.length} đợt đã nghiệm thu` : undefined}
            />
            {loading ? (
              <Skeleton className="h-72 w-full" />
            ) : error ? (
              <EmptyState icon={FileBarChart} title="Không tải được báo cáo" description={error} action={<Button variant="outline" onClick={() => void load()}>Thử lại</Button>} />
            ) : !cycles.length ? (
              <EmptyState icon={FileBarChart} title="Chưa có đợt nào được nghiệm thu" description="Báo cáo được lưu tự động khi Leader/Admin nghiệm thu một đợt." />
            ) : (
              cycles.map((cycle) => <CycleReportCard key={cycle._id} cycle={cycle} memberName={memberName} memberRole={memberRole} />)
            )}
          </>
        )}
      </PageBody>
  );
}
