'use client';

import Link from 'next/link';
import { CONTENT_TYPE_LABELS } from '@qcc/shared';
import { FolderKanban } from 'lucide-react';
import type { DashboardOverview } from '@/features/dashboard/api/dashboard-api';
import { EmptyState } from '@/components/app/empty-state';
import { AvatarStack, projectColor } from '@/components/app/user-avatar';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

/** Nhãn ngày nghiệm thu: đỏ khi đã qua/còn ≤ 3 ngày */
function cycleLabel(cycle: DashboardOverview['projects'][number]['cycle']) {
  if (!cycle) return { text: 'Chưa mở đợt', tone: 'text-muted-foreground italic' };
  if (cycle.daysLeft < 0) return { text: `Quá hạn nghiệm thu ${-cycle.daysLeft} ngày`, tone: 'text-danger font-semibold' };
  if (cycle.daysLeft === 0) return { text: 'Nghiệm thu hôm nay', tone: 'text-danger font-semibold' };
  if (cycle.daysLeft <= 3) return { text: `Còn ${cycle.daysLeft} ngày nghiệm thu`, tone: 'text-amber-600 font-semibold' };
  return { text: `Nghiệm thu ${formatDate(cycle.acceptanceDueDate)}`, tone: 'text-muted-foreground' };
}

/** Tiến độ từng dự án (đợt đang chạy): dự án rủi ro lên đầu */
export function DashboardProjects({ projects }: { projects: DashboardOverview['projects'] }) {
  return (
    <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
      <header className="flex items-center justify-between border-b px-5 py-4">
        <h2 className="text-base font-extrabold tracking-tight">Tiến độ dự án</h2>
        <Link href="/projects" className="text-sm font-semibold text-primary hover:underline">Tất cả dự án</Link>
      </header>
      {!projects.length ? (
        <div className="p-5"><EmptyState icon={FolderKanban} title="Chưa có dự án đang hoạt động" /></div>
      ) : (
        <>
          <div className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.3fr)_4.5rem_4.5rem_6rem] gap-4 border-b bg-muted/40 px-5 py-2 text-xs font-medium text-muted-foreground lg:grid">
            <span>Dự án</span><span>Leader</span><span>Tiến độ đợt</span>
            <span className="text-right">Quá hạn</span><span className="text-right">Chờ khách</span><span className="text-right">Task</span>
          </div>
          <ul className="divide-y">
            {projects.map((project) => {
              const label = cycleLabel(project.cycle);
              return (
                <li key={project.projectId}>
                  <Link
                    href={`/projects/${project.projectId}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-3 transition hover:bg-accent/50 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.3fr)_4.5rem_4.5rem_6rem]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl text-sm font-extrabold', projectColor(project.name).tile)}>
                        {project.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{project.name}</span>
                        <span className={cn('block truncate text-xs', label.tone)}>
                          {project.cycle ? `${project.cycle.name} · ` : ''}{label.text}
                        </span>
                        {project.kpi?.length ? (
                          <span className="mt-0.5 flex flex-wrap gap-1">
                            {project.kpi.map((item) => (
                              <span
                                key={item.contentType}
                                className={cn(
                                  'rounded px-1.5 text-[10px] font-bold tabular-nums',
                                  item.aired >= item.target ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-50 text-primary',
                                )}
                              >
                                KPI {CONTENT_TYPE_LABELS[item.contentType]} {item.aired}/{item.target}
                              </span>
                            ))}
                          </span>
                        ) : null}
                      </span>
                    </span>
                    <span className="justify-self-end lg:justify-self-start">
                      <AvatarStack people={project.leaders.map((leader) => ({ name: leader.name, role: leader.role }))} />
                    </span>
                    <span className="col-span-2 flex items-center gap-2 lg:col-span-1">
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn('block h-full rounded-full', project.overdue ? 'bg-danger' : 'bg-emerald-500')}
                          style={{ width: `${project.progress}%` }}
                        />
                      </span>
                      <span className="w-10 text-right text-xs font-bold tabular-nums">{project.progress}%</span>
                    </span>
                    {/* Điện thoại: gộp số liệu thành 1 dòng */}
                    <span className="col-span-2 text-xs text-muted-foreground lg:hidden">
                      {project.done}/{project.total} task xong
                      {project.overdue ? <span className="font-semibold text-danger"> · {project.overdue} quá hạn</span> : null}
                      {project.clientReview ? <span className="font-semibold text-status-client-review"> · {project.clientReview} chờ khách</span> : null}
                    </span>
                    <Num label="Quá hạn" value={project.overdue} tone={project.overdue ? 'text-danger' : undefined} />
                    <Num label="Chờ khách" value={project.clientReview} tone={project.clientReview ? 'text-status-client-review' : undefined} />
                    <Num label="Task" value={`${project.done}/${project.total}`} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function Num({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <span className={cn('hidden text-right text-sm font-semibold tabular-nums lg:block', tone)}>
      <span className="sr-only">{label}: </span>{value}
    </span>
  );
}
