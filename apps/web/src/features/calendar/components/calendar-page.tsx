'use client';

import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, ShieldAlert, X } from 'lucide-react';
import type { CalendarFilter } from '@/features/tasks/lib/calendar-grid';
import { EmptyState } from '@/components/app/empty-state';
import { PageBody, PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AgendaList, MonthGrid } from './calendar-views';
import { CalendarLegend } from './calendar-legend';
import { CalendarTaskPanel } from './calendar-task-panel';
import type { CalendarTask } from '@/features/calendar/api/calendar-api';
import { ALL, useCalendar } from './use-calendar';

const KIND_LABELS: Record<CalendarFilter, string> = { all: 'Hạn & lịch air', due: 'Chỉ hạn công việc', air: 'Chỉ lịch air' };

/** Lịch tổng mọi dự án: hạn công việc + lịch lên bài (air) */
export function CalendarPage() {
  const state = useCalendar();
  /** Task đang mở trong khung bên phải */
  const [openTask, setOpenTask] = useState<CalendarTask | null>(null);
  const [year, month] = state.monthKey.split('-').map(Number);

  return (
    <PageBody wide className="max-w-7xl">
      <PageHeader eyebrow="Lịch" title="Lịch tổng" description="Hạn công việc và lịch air của mọi dự án đang chạy – bấm vào việc để mở trong dự án." />

      {!state.allowed ? (
        <EmptyState icon={ShieldAlert} title="Chỉ Admin xem được Lịch tổng" description="Xem lịch của từng dự án trong tab Lịch của dự án." />
      ) : (
      <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
        <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="size-9" aria-label="Tháng trước" onClick={state.prev}><ChevronLeft /></Button>
            <h2 className="min-w-36 text-center text-lg font-extrabold tracking-tight tabular-nums">Tháng {month}, {year}</h2>
            <Button variant="ghost" size="icon" className="size-9" aria-label="Tháng sau" onClick={state.next}><ChevronRight /></Button>
            <Button variant="outline" size="sm" disabled={state.isCurrentMonth} onClick={state.goToday}>Hôm nay</Button>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Select value={state.kind} onValueChange={(value) => state.setKind(value as CalendarFilter)}>
              <SelectTrigger size="sm" className="w-40" aria-label="Loại lịch"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(KIND_LABELS) as CalendarFilter[]).map((key) => <SelectItem key={key} value={key}>{KIND_LABELS[key]}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={state.projectId} onValueChange={state.setProjectId}>
              <SelectTrigger size="sm" className="w-44" aria-label="Dự án"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Mọi dự án</SelectItem>
                {state.projects.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={state.ownerId} onValueChange={state.setOwnerId} disabled={state.mine}>
              <SelectTrigger size="sm" className="w-40" aria-label="Người phụ trách"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Mọi người</SelectItem>
                {state.owners.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="sm" variant={state.mine ? 'default' : 'outline'} aria-pressed={state.mine} onClick={() => state.setMine(!state.mine)}>
              Việc của tôi
            </Button>
            {state.filtersActive ? (
              <Button size="sm" variant="ghost" onClick={state.clearFilters}><X />Bỏ lọc</Button>
            ) : null}
          </div>
        </header>

        <CalendarLegend projects={state.projects} />

        {state.error ? (
          <div className="p-6"><EmptyState icon={CalendarDays} title="Không tải được lịch" description={state.error} action={<Button variant="outline" onClick={state.reload}>Thử lại</Button>} /></div>
        ) : state.loading || !state.month ? (
          <div className="grid grid-cols-7 gap-1 p-2">{Array.from({ length: 35 }, (_, index) => <Skeleton key={index} className="h-28" />)}</div>
        ) : (
          <>
            {!state.events.length ? (
              <p className="px-4 py-3 text-center text-sm text-muted-foreground">
                {state.hasAny ? 'Không có việc nào khớp bộ lọc trong tháng này.' : 'Tháng này chưa có hạn công việc hoặc lịch air.'}
              </p>
            ) : null}
            <div className={cn('hidden md:block')}><MonthGrid month={state.month} onOpen={setOpenTask} /></div>
            <div className="md:hidden"><AgendaList month={state.month} onOpen={setOpenTask} /></div>
          </>
        )}
      </section>
      )}

      {openTask ? (
        <CalendarTaskPanel
          key={openTask._id}
          projectId={openTask.projectId}
          cycleId={openTask.cycleId}
          taskId={openTask._id}
          onClose={() => {
            setOpenTask(null);
            state.reload(); // cập nhật lịch sau khi thao tác trong task
          }}
        />
      ) : null}
    </PageBody>
  );
}
