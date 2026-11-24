'use client';

import { ProjectCycleStatus, WorkspaceRole } from '@qcc/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/features/auth/auth-provider';
import {
  ApiProject,
  ApiProjectCycle,
  ApiProjectTeamMember,
  getProject,
  getProjectCycles,
  getProjectTeam,
} from '@/features/projects/api/projects-api';
import { TASK_STATUS_LABELS } from '@/lib/labels';

function formatReportDate(value?: string): string {
  if (!value) return 'Chưa có dữ liệu';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Chưa có dữ liệu';
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function ProjectCycleReportsPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const { status, member, user } = useAuth();
  const isAdmin = member?.role === WorkspaceRole.Admin;
  const [project, setProject] = useState<ApiProject | null>(null);
  const [cycles, setCycles] = useState<ApiProjectCycle[]>([]);
  const [team, setTeam] = useState<ApiProjectTeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (status === 'loading') return;
    if (status !== 'authenticated' || !isAdmin) {
      setLoading(false);
      setProject(null);
      setCycles([]);
      setTeam([]);
      return;
    }

    let active = true;
    setLoading(true);
    setError('');
    void Promise.all([
      getProject(projectId),
      getProjectCycles(projectId),
      getProjectTeam(projectId),
    ])
      .then(([projectData, projectCycles, projectTeam]) => {
        if (!active) return;
        setProject(projectData);
        setCycles(projectCycles.filter(
          (cycle) => cycle.status === ProjectCycleStatus.Accepted,
        ));
        setTeam(projectTeam);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Không thể tải báo cáo nghiệm thu.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, projectId, reloadKey, status]);

  const teamById = useMemo(
    () => new Map(team.map((person) => [person.userId, person])),
    [team],
  );
  const memberName = (userId: string) =>
    teamById.get(userId)?.name ??
    (userId === user?.id ? user?.name : undefined) ??
    'Thành viên dự án';

  if (status === 'loading') {
    return (
      <main className="mytasks-main project-detail-main">
        <div className="mytasks-content project-detail-content">
          <p role="status">Đang kiểm tra quyền truy cập...</p>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="mytasks-main project-detail-main">
        <div className="mytasks-content project-detail-content">
          <Link className="project-back-link" href="/projects">
            ← Danh sách dự án
          </Link>
          <section className="project-cycle-report-access-denied" role="alert">
            <h1>Chỉ Admin mới được xem báo cáo nghiệm thu</h1>
            <p>Báo cáo có dữ liệu tổng hợp theo người phụ trách và chỉ dành cho Admin workspace.</p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="mytasks-main project-detail-main">
      <header className="mytasks-topbar">
        <div className="breadcrumb">
          <Link href="/projects">Dự án</Link>
          {project ? <Link href={`/projects/${projectId}`}>{project.name}</Link> : null}
          <strong>Báo cáo nghiệm thu</strong>
        </div>
      </header>
      <div className="mytasks-content project-detail-content">
        <Link className="project-back-link" href={`/projects/${projectId}`}>
          ← Chi tiết dự án
        </Link>
        <header className="project-detail-heading">
          <div className="project-detail-title">
            <span className="project-detail-mark" aria-hidden="true">✓</span>
            <div>
              <p className="page-eyebrow">BÁO CÁO DỰ ÁN</p>
              <h1>Báo cáo nghiệm thu</h1>
              <p className="page-description">
                {project?.name ?? 'Đang tải thông tin dự án'}
              </p>
            </div>
          </div>
        </header>

        {loading ? (
          <div className="project-cycle-report-empty" role="status">
            Đang tải báo cáo nghiệm thu...
          </div>
        ) : null}
        {!loading && error ? (
          <div className="project-calendar-empty" role="alert">
            Không thể tải báo cáo: {error}
            <button
              type="button"
              className="projects-secondary-button"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Tải lại
            </button>
          </div>
        ) : null}
        {!loading && !error && cycles.length === 0 ? (
          <div className="project-cycle-report-empty">
            Dự án chưa có đợt nào được nghiệm thu.
          </div>
        ) : null}
        {!loading && !error ? (
          <div className="project-cycle-reports-list">
            {cycles.map((cycle) => (
              <section
                className="project-cycle-report"
                aria-labelledby={`project-cycle-report-${cycle._id}`}
                key={cycle._id}
              >
                <header className="project-cycle-report-header">
                  <div>
                    <p className="project-cycle-report-eyebrow">
                      ĐỢT {cycle.sequence} · ĐÃ NGHIỆM THU
                    </p>
                    <h2 id={`project-cycle-report-${cycle._id}`}>{cycle.name}</h2>
                    <p>
                      Thời gian: {formatReportDate(cycle.startDate)} – {formatReportDate(cycle.acceptanceDueDate)}
                      {' · Ngày nghiệm thu: '}
                      {formatReportDate(cycle.acceptedAt)}
                      {' · Người nghiệm thu: '}
                      {cycle.acceptedBy
                        ? teamById.get(cycle.acceptedBy)?.name ??
                          (cycle.acceptedBy === user?.id ? user?.name : undefined) ??
                          'Quản lý dự án'
                        : 'Chưa có dữ liệu'}
                    </p>
                  </div>
                </header>
                {cycle.reportSnapshot ? (
                  <>
                    <div className="project-cycle-report-stats">
                      <article>
                        <span>Tổng task</span>
                        <strong>{cycle.reportSnapshot.taskCount}</strong>
                      </article>
                      <article>
                        <span>Hoàn thành</span>
                        <strong>{cycle.reportSnapshot.completedCount}</strong>
                      </article>
                      <article>
                        <span>Tỷ lệ hoàn thành</span>
                        <strong>
                          {cycle.reportSnapshot.taskCount
                            ? Math.round(
                              cycle.reportSnapshot.completedCount /
                              cycle.reportSnapshot.taskCount *
                              100,
                            )
                            : 0}%
                        </strong>
                      </article>
                      <article>
                        <span>Trễ hạn</span>
                        <strong>{cycle.reportSnapshot.overdueCount}</strong>
                      </article>
                    </div>
                    <div className="project-cycle-report-grid">
                      <section className="project-cycle-report-section">
                        <h3>Task theo trạng thái</h3>
                        {cycle.reportSnapshot.statusCounts.length ? (
                          <ul>
                            {cycle.reportSnapshot.statusCounts.map(({ statusType, count }) => (
                              <li key={statusType}>
                                <span className={`project-cycle-report-status status-${statusType}`}>
                                  {TASK_STATUS_LABELS[statusType]}
                                </span>
                                <strong>{count}</strong>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p>Đợt không có task.</p>
                        )}
                      </section>
                      <section className="project-cycle-report-section">
                        <h3>Kết quả theo người phụ trách</h3>
                        {cycle.reportSnapshot.assigneeCounts.length ? (
                          <ul>
                            {cycle.reportSnapshot.assigneeCounts.map((entry) => (
                              <li key={entry.userId}>
                                <span>{memberName(entry.userId)}</span>
                                <strong>{entry.completedCount}/{entry.taskCount} hoàn thành</strong>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p>Đợt chưa có task được phân công.</p>
                        )}
                      </section>
                    </div>
                  </>
                ) : (
                  <p className="project-cycle-report-empty">
                    Đợt đã nghiệm thu nhưng chưa có snapshot báo cáo.
                  </p>
                )}
                {cycle.acceptanceNote ? (
                  <p className="project-cycle-report-note">
                    <strong>Ghi chú nghiệm thu:</strong> {cycle.acceptanceNote}
                  </p>
                ) : null}
              </section>
            ))}
          </div>
        ) : null}
      </div>
    </main>
  );
}
