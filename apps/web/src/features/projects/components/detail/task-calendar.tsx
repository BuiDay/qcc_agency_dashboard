'use client';

import { useMemo, useState } from 'react';
import { TaskType } from '@qcc/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ApiProjectCycle } from '@/features/projects/api/projects-api';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { STATUS_STYLES, StatusDot } from '@/features/tasks/components/task-status';
import { Button } from '@/components/ui/button';
import { formatDateKey, formatTime, localDateKey, toDateKey, todayKey } from '@/lib/dates';
import { TASK_STATUS_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import type { CalendarFilter } from './task-toolbar';

interface CalendarEvent {
  task: ApiTask;
  kind: 'due' | 'air';
  at: string;
}

interface CalendarMonth {
  key: string; // YYYY-MM
  label: string;
  days: { date: Date; key: string; inMonth: boolean; inCycle: boolean; events: CalendarEvent[] }[];
}

/** Sự kiện lịch của task: hạn hoàn thành và/hoặc giờ air */
export function taskEvents(tasks: ApiTask[], filter: CalendarFilter): CalendarEvent[] {
  return tasks.flatMap((task) => [
    ...(task.dueDate && filter !== 'air' ? [{ task, kind: 'due' as const, at: task.dueDate }] : []),
    ...(task.taskType === TaskType.Publication && task.airAt && filter !== 'due'
      ? [{ task, kind: 'air' as const, at: task.airAt }]
      : []),
  ]);
}

/** Lưới tháng (tuần bắt đầu thứ Hai) cho mọi tháng trong khoảng đợt */
export function buildCalendarMonths(startKey: string, endKey: string, events: CalendarEvent[]): CalendarMonth[] {
  const byDate = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const key = toDateKey(event.at);
    if (key) byDate.set(key, [...(byDate.get(key) ?? []), event]);
  }
  const [startYear, startMonth] = startKey.split('-').map(Number);
  const [endYear, endMonth] = endKey.split('-').map(Number);
  const last = new Date(endYear, endMonth - 1, 1);
  const months: CalendarMonth[] = [];
  for (let first = new Date(startYear, startMonth - 1, 1); first <= last; first = new Date(first.getFullYear(), first.getMonth() + 1, 1)) {
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const offset = (first.getDay() + 6) % 7;
    const gridStart = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    const days = Array.from({ length: Math.ceil((offset + daysInMonth) / 7) * 7 }, (_, index) => {
      const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index);
      const key = localDateKey(date);
      const inMonth = date.getMonth() === first.getMonth();
      const inCycle = inMonth && key >= startKey && key <= endKey;
      return { date, key, inMonth, inCycle, events: inCycle ? byDate.get(key) ?? [] : [] };
    });
    months.push({ key: localDateKey(first).slice(0, 7), label: `Tháng ${first.getMonth() + 1}, ${first.getFullYear()}`, days });
  }
  return months;
}

interface TaskCalendarProps {
  cycle: ApiProjectCycle | null;
  /** Task sau khi lọc tìm kiếm/người phụ trách */
  tasks: ApiTask[];
  /** Có sự kiện nào trước khi lọc không (phân biệt "trống" và "không khớp bộ lọc") */
  hasAnyEvents: boolean;
  filter: CalendarFilter;
  memberName: (userId: string) => string;
  onOpenTask: (task: ApiTask) => void;
}

export function TaskCalendar({ cycle, tasks, hasAnyEvents, filter, memberName, onOpenTask }: TaskCalendarProps) {
  const startKey = cycle ? toDateKey(cycle.startDate) : '';
  const endKey = cycle ? toDateKey(cycle.acceptanceDueDate) : '';
  const today = todayKey();
  const events = useMemo(() => taskEvents(tasks, filter), [tasks, filter]);
  const months = useMemo(
    () => (startKey && endKey ? buildCalendarMonths(startKey, endKey, events) : []),
    [startKey, endKey, events],
  );
  // Mặc định mở tháng hiện tại nếu nằm trong đợt
  const [monthKey, setMonthKey] = useState(today.slice(0, 7));
  const index = Math.max(0, months.findIndex((month) => month.key === monthKey));
  const month = months[index];

  if (!cycle) {
    return <Empty>Tạo hoặc chọn một đợt để xem lịch.</Empty>;
  }

  return (
    <section aria-label="Lịch dự án" className="overflow-hidden rounded-2xl border bg-card shadow-card">
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold tracking-tight">{month?.label}</h2>
          <p className="text-xs text-muted-foreground">
            {cycle.name} · {formatDateKey(startKey)} – {formatDateKey(endKey)}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" disabled={today < startKey || today > endKey} onClick={() => setMonthKey(today.slice(0, 7))}>
            Hôm nay
          </Button>
          <Button variant="ghost" size="icon" className="size-8" aria-label="Tháng trước" disabled={index <= 0} onClick={() => setMonthKey(months[index - 1].key)}>
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" className="size-8" aria-label="Tháng sau" disabled={index >= months.length - 1} onClick={() => setMonthKey(months[index + 1].key)}>
            <ChevronRight />
          </Button>
        </div>
      </header>

      {!hasAnyEvents ? (
        <Empty>Đợt này chưa có hạn công việc hoặc lịch air.</Empty>
      ) : events.length === 0 ? (
        <Empty>Không có lịch phù hợp với bộ lọc.</Empty>
      ) : null}

      {month ? (
        <div className="overflow-x-auto">
          <div className="grid min-w-[46rem] grid-cols-7">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((day) => (
              <div key={day} className="border-b px-2 py-1.5 text-xs font-medium text-muted-foreground">{day}</div>
            ))}
            {month.days.map((day) => (
              <div
                key={day.key}
                className={cn(
                  'min-h-28 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0',
                  !day.inCycle && 'bg-muted/40',
                )}
              >
                {day.inMonth ? (
                  <time
                    dateTime={day.key}
                    className={cn(
                      'mb-1 inline-grid size-6 place-items-center rounded-full text-xs tabular-nums',
                      day.inCycle ? 'text-foreground' : 'text-muted-foreground/50',
                      day.key === today && 'bg-primary font-semibold text-primary-foreground',
                    )}
                  >
                    {day.date.getDate()}
                  </time>
                ) : null}
                <div className="flex flex-col gap-1">
                  {day.events.map(({ task, kind, at }) => (
                    <button
                      key={`${task._id}-${kind}`}
                      type="button"
                      onClick={() => onOpenTask(task)}
                      title={`${kind === 'air' ? 'Lịch air' : 'Hạn công việc'} · ${TASK_STATUS_LABELS[task.statusType]} · ${task.title} · ${memberName(task.ownerId)}`}
                      className={cn(
                        'w-full rounded px-1.5 py-1 text-left text-[11px] leading-tight hover:brightness-95',
                        STATUS_STYLES[task.statusType].soft,
                      )}
                    >
                      <span className="flex items-center gap-1 font-medium">
                        <StatusDot status={task.statusType} className="size-1.5" />
                        {kind === 'air' ? <span className="font-semibold text-primary">Air {formatTime(at)}</span> : null}
                        <span className="truncate">{task.title}</span>
                      </span>
                      <span className="block truncate text-muted-foreground">{memberName(task.ownerId)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}
