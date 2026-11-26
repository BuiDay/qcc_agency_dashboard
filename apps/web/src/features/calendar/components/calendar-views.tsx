'use client';

import { useState } from 'react';
import type { CalendarTask } from '@/features/calendar/api/calendar-api';

type OnOpen = (task: CalendarTask) => void;
import type { CalendarMonth } from '@/features/tasks/lib/calendar-grid';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { todayKey } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { CalendarEventChip } from './calendar-event-chip';

/** Mỗi ô ngày hiện tối đa từng này sự kiện, còn lại bấm "+N" */
const MAX_PER_DAY = 3;
const dayTitle = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' });

type Day = CalendarMonth<CalendarTask>['days'][number];

/** Lưới tháng (máy tính / máy tính bảng) */
export function MonthGrid({ month, onOpen }: { month: CalendarMonth<CalendarTask>; onOpen: OnOpen }) {
  const today = todayKey();
  const [openDay, setOpenDay] = useState<Day | null>(null);
  return (
    <>
      <div className="grid grid-cols-7">
        {['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'].map((day) => (
          <div key={day} className="border-b px-2 py-2 text-xs font-semibold text-muted-foreground">{day}</div>
        ))}
        {month.days.map((day) => (
          <div key={day.key} className={cn('min-h-32 min-w-0 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0', !day.inMonth && 'bg-muted/40')}>
            {day.inMonth ? (
              <time
                dateTime={day.key}
                className={cn(
                  'mb-1 inline-grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums',
                  day.key === today ? 'bg-primary text-primary-foreground' : 'text-foreground',
                )}
              >
                {day.date.getDate()}
              </time>
            ) : null}
            <div className="flex flex-col gap-1">
              {day.events.slice(0, MAX_PER_DAY).map((event) => (
                <CalendarEventChip key={`${event.task._id}-${event.kind}`} event={event} compact onOpen={onOpen} />
              ))}
              {day.events.length > MAX_PER_DAY ? (
                <button type="button" className="rounded px-1.5 py-0.5 text-left text-[11px] font-semibold text-primary hover:bg-accent" onClick={() => setOpenDay(day)}>
                  +{day.events.length - MAX_PER_DAY} việc khác
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <Dialog open={Boolean(openDay)} onOpenChange={(open) => !open && setOpenDay(null)}>
        <DialogContent className="max-h-[85svh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="first-letter:uppercase">{openDay ? dayTitle.format(openDay.date) : ''}</DialogTitle>
            <DialogDescription>{openDay?.events.length} việc trong ngày</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            {openDay?.events.map((event) => (
              <CalendarEventChip key={`${event.task._id}-${event.kind}`} event={event} onOpen={(task) => { setOpenDay(null); onOpen(task); }} />
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Danh sách theo ngày (điện thoại): chỉ ngày có việc, hôm nay được đánh dấu */
export function AgendaList({ month, onOpen }: { month: CalendarMonth<CalendarTask>; onOpen: OnOpen }) {
  const today = todayKey();
  const days = month.days.filter((day) => day.inMonth && day.events.length);
  return (
    <ol className="divide-y">
      {days.map((day) => (
        <li key={day.key} className="flex gap-3 px-4 py-3">
          <div className={cn('w-12 shrink-0 text-center', day.key === today ? 'text-primary' : day.key < today ? 'text-muted-foreground' : 'text-foreground')}>
            <div className="text-[11px] font-semibold uppercase">{['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][day.date.getDay()]}</div>
            <div className={cn('mx-auto grid size-9 place-items-center rounded-full text-lg font-extrabold tabular-nums', day.key === today && 'bg-primary text-primary-foreground')}>
              {day.date.getDate()}
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {day.events.map((event) => <CalendarEventChip key={`${event.task._id}-${event.kind}`} event={event} onOpen={onOpen} />)}
          </div>
        </li>
      ))}
    </ol>
  );
}
