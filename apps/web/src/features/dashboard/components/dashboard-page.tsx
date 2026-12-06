'use client';

import {
  AlarmClockOff,
  CalendarClock,
  CalendarDays,
  CircleCheckBig,
  FolderKanban,
  Hourglass,
  Inbox,
  LayoutDashboard,
  ListTodo,
  RefreshCw,
  ShieldAlert,
  Target,
} from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { StatTile } from '@/components/app/stat-tile';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { DashboardAttention } from './dashboard-attention';
import { ClientWaits, PeopleLoad, StatusBreakdown } from './dashboard-panels';
import { DashboardProjects } from './dashboard-projects';
import { DashboardLeads } from './dashboard-leads';
import { useDashboard } from './use-dashboard';

const today = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Trang Tổng quan cho Admin: số liệu toàn agency + việc cần xử lý + tiến độ dự án */
export function DashboardPage() {
  const { allowed, data, error, refreshing, reload } = useDashboard();

  return (
    <PageBody wide className="max-w-7xl">
      <PageHeader
        eyebrow="Tổng quan"
        title="Bảng điều khiển"
        description={`${today.format(new Date())} · Số liệu các đợt đang thực hiện, tự cập nhật mỗi phút.`}
        actions={
          allowed ? (
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link href="/calendar"><CalendarDays />Lịch tổng</Link>
              </Button>
              <Button variant="outline" size="icon" aria-label="Làm mới" disabled={refreshing} onClick={() => void reload()}>
                <RefreshCw className={cn(refreshing && 'animate-spin')} />
              </Button>
            </div>
          ) : null
        }
      />

      {!allowed ? (
        <EmptyState icon={ShieldAlert} title="Chỉ Admin xem được trang Tổng quan" />
      ) : error && !data ? (
        <EmptyState icon={LayoutDashboard} title="Không tải được số liệu" description={error} action={<Button variant="outline" onClick={() => void reload()}>Thử lại</Button>} />
      ) : !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-20" />)}</div>
          <Skeleton className="h-64" />
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Số liệu chính">
            <StatTile label="Dự án đang chạy" value={data.counts.activeProjects} hint={data.counts.projectsWithoutCycle ? `${data.counts.projectsWithoutCycle} chưa mở đợt` : undefined} icon={FolderKanban} tone="indigo" />
            <StatTile label="Task đang mở" value={data.counts.openTasks} hint={`${data.counts.internalReview} chờ duyệt nội bộ`} icon={ListTodo} tone="slate" />
            <StatTile label="Quá hạn" value={data.counts.overdue} icon={AlarmClockOff} tone="red" />
            <StatTile label="Đến hạn 7 ngày tới" value={data.counts.dueNext7Days} hint={data.counts.dueToday ? `${data.counts.dueToday} hôm nay` : undefined} icon={CalendarClock} tone="amber" />
            <StatTile label="Chờ tiếp nhận" value={data.counts.pendingAcceptance} hint={data.counts.declined ? `${data.counts.declined} báo bận` : undefined} icon={Inbox} tone="indigo" />
            <StatTile label="Chờ khách duyệt" value={data.counts.clientReview} hint={data.counts.revision ? `${data.counts.revision} đang chỉnh sửa` : undefined} icon={Hourglass} tone="violet" />
            <StatTile label={`Đúng hạn tháng ${Number(data.month.slice(5))}`} value={data.counts.onTimeRate === null ? '–' : `${data.counts.onTimeRate}%`} hint={data.counts.lateThisMonth ? `${data.counts.lateThisMonth} task bị tính trễ` : undefined} icon={Target} tone="lime" muteWhenZero={false} />
            <StatTile label="Hoàn thành tháng này" value={data.counts.doneThisMonth} icon={CircleCheckBig} tone="pink" />
          </section>

          <div className="grid gap-6 lg:grid-cols-3 [&>*]:min-w-0">
            <DashboardAttention attention={data.attention} />
            <StatusBreakdown items={data.statusBreakdown} />
          </div>
          <DashboardProjects projects={data.projects} />
          <div className={cn('grid gap-6 [&>*]:min-w-0', data.leads ? 'lg:grid-cols-3' : 'lg:grid-cols-2')}>
            {data.leads ? <DashboardLeads leads={data.leads} /> : null}
            <ClientWaits items={data.clientWaits} />
            <PeopleLoad items={data.people} />
          </div>
        </>
      )}
    </PageBody>
  );
}
