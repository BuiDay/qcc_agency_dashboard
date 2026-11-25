import { CONTENT_TYPE_LABELS, CycleKpiStatus, TASK_STATUS_ORDER, TaskStatusType, WorkspaceRole } from '@qcc/shared';
import { CheckCircle2 } from 'lucide-react';
import type { ApiProjectCycle } from '@/features/projects/api/projects-api';
import { STATUS_STYLES, StatusDot } from '@/features/tasks/components/task-status';
import { UserAvatar } from '@/components/app/user-avatar';
import { formatDate } from '@/lib/dates';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';

/** Báo cáo 1 đợt đã nghiệm thu, từ snapshot lưu lúc nghiệm thu (không đổi về sau) */
export function CycleReportCard({
  cycle,
  memberName,
  memberRole,
}: {
  cycle: ApiProjectCycle;
  memberName: (userId: string) => string;
  memberRole: (userId: string) => WorkspaceRole | null;
}) {
  const report = cycle.reportSnapshot;
  const rate = report?.taskCount ? Math.round((report.completedCount / report.taskCount) * 100) : 0;
  const statusCounts = report
    ? TASK_STATUS_ORDER.map((status) => ({ status, count: report.statusCounts.find((item) => item.statusType === status)?.count ?? 0 })).filter((item) => item.count)
    : [];

  return (
    <article aria-labelledby={`report-${cycle._id}`} className="overflow-hidden rounded-2xl border bg-card shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4">
        <div>
          <p className="eyebrow">Đợt {cycle.sequence} · Đã nghiệm thu</p>
          <h2 id={`report-${cycle._id}`} className="text-xl font-extrabold tracking-tight">{cycle.name}</h2>
          <p className="text-sm text-muted-foreground">
            {formatDate(cycle.startDate)} – {formatDate(cycle.acceptanceDueDate)}
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="inline-flex items-center gap-1.5 font-medium text-status-done">
            <CheckCircle2 className="size-4" />Nghiệm thu {formatDate(cycle.acceptedAt)}
          </p>
          <p className="text-muted-foreground">bởi {cycle.acceptedBy ? memberName(cycle.acceptedBy) : '—'}</p>
        </div>
      </header>

      {report ? (
        <div className="grid gap-6 p-5 lg:grid-cols-2">
          <div className="space-y-5">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Kpi label="Tổng task" value={report.taskCount} />
              <Kpi label="Hoàn thành" value={report.completedCount} />
              <Kpi label="Tỷ lệ" value={`${rate}%`} />
              <Kpi label="Trễ hạn" value={report.overdueCount} alert={report.overdueCount > 0} />
            </dl>
            <section className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Task theo trạng thái</h3>
              {statusCounts.length ? (
                <>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
                    {statusCounts.map(({ status, count }) => (
                      <span key={status} className={STATUS_STYLES[status as TaskStatusType].dot} style={{ width: `${(count / report.taskCount) * 100}%` }} />
                    ))}
                  </div>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {statusCounts.map(({ status, count }) => (
                      <li key={status} className="inline-flex items-center gap-1.5">
                        <StatusDot status={status} />{TASK_STATUS_LABELS[status]} <span className="tabular-nums text-muted-foreground">{count}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Đợt không có task.</p>
              )}
            </section>
            {cycle.kpiResult?.items.length ? (
              <section className="space-y-2">
                <h3 className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  KPI đợt (đã air / mục tiêu)
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] tracking-normal normal-case', cycle.kpiResult.achieved ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-danger')}>
                    {cycle.kpiResult.achieved ? 'Đạt' : 'Chưa đạt'}
                  </span>
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] tracking-normal normal-case', cycle.kpiResult.status === CycleKpiStatus.Confirmed ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-100 text-orange-800')}>
                    {cycle.kpiResult.status === CycleKpiStatus.Confirmed
                      ? `Đã chốt${cycle.kpiResult.confirmedBy ? ` · ${memberName(cycle.kpiResult.confirmedBy)}` : ''}`
                      : 'Chờ người giám sát chốt'}
                  </span>
                </h3>
                <dl className="grid grid-cols-2 gap-3">
                  {cycle.kpiResult.items.map((item) => (
                    <Kpi
                      key={item.contentType}
                      label={`${CONTENT_TYPE_LABELS[item.contentType]} (lên lịch ${item.planned})`}
                      value={`${item.aired}/${item.target}`}
                      alert={item.aired < item.target}
                    />
                  ))}
                </dl>
                {cycle.kpiResult.confirmNote ? <p className="text-sm text-muted-foreground">Nhận xét: “{cycle.kpiResult.confirmNote}”</p> : null}
              </section>
            ) : null}
            {cycle.acceptanceNote ? (
              <section className="rounded-lg bg-muted px-3 py-2 text-sm">
                <span className="font-medium">Ghi chú nghiệm thu: </span>{cycle.acceptanceNote}
              </section>
            ) : null}
          </div>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Theo người phụ trách</h3>
            {report.assigneeCounts.length ? (
              <ul className="divide-y rounded-lg border">
                {[...report.assigneeCounts].sort((a, b) => b.taskCount - a.taskCount).map((entry) => {
                  const percent = entry.taskCount ? Math.round((entry.completedCount / entry.taskCount) * 100) : 0;
                  const name = memberName(entry.userId);
                  return (
                    <li key={entry.userId} className="flex items-center gap-3 px-3 py-2.5">
                      <UserAvatar name={name} role={memberRole(entry.userId)} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                      <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-muted sm:block">
                        <span className={cn('block h-full', percent === 100 ? 'bg-status-done' : 'bg-primary')} style={{ width: `${percent}%` }} />
                      </div>
                      <span className="w-14 text-right text-sm tabular-nums">{entry.completedCount}/{entry.taskCount}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Chưa có dữ liệu.</p>
            )}
          </section>
        </div>
      ) : (
        <p className="p-5 text-sm text-muted-foreground">Đợt này không có báo cáo lưu lại.</p>
      )}
    </article>
  );
}

function Kpi({ label, value, alert }: { label: string; value: number | string; alert?: boolean }) {
  return (
    <div className="rounded-xl border px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn('text-2xl font-extrabold tabular-nums', alert && 'text-danger')}>{value}</dd>
    </div>
  );
}
