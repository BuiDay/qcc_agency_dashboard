// Dựng lưới lịch tháng + sự kiện task (hạn công việc, giờ air). Dùng cho lịch dự án và lịch tổng.
import { TaskType } from '@qcc/shared';
import type { ApiTask } from '@/features/tasks/api/tasks-api';
import { localDateKey, toDateKey } from '@/lib/dates';

/** all = cả hạn và air */
export type CalendarFilter = 'all' | 'due' | 'air';

export interface CalendarEvent<T extends ApiTask = ApiTask> {
  task: T;
  kind: 'due' | 'air';
  at: string;
}

export interface CalendarMonth<T extends ApiTask = ApiTask> {
  key: string; // YYYY-MM
  label: string;
  days: { date: Date; key: string; inMonth: boolean; inCycle: boolean; events: CalendarEvent<T>[] }[];
}

/** Sự kiện lịch của task: hạn hoàn thành và/hoặc giờ air */
export function taskEvents<T extends ApiTask>(tasks: T[], filter: CalendarFilter): CalendarEvent<T>[] {
  return tasks.flatMap((task) => [
    ...(task.dueDate && filter !== 'air' ? [{ task, kind: 'due' as const, at: task.dueDate }] : []),
    ...(task.taskType === TaskType.Publication && task.airAt && filter !== 'due'
      ? [{ task, kind: 'air' as const, at: task.airAt }]
      : []),
  ]);
}

/** Lưới tháng (tuần bắt đầu thứ Hai) cho mọi tháng trong khoảng [startKey, endKey]; ngày ngoài khoảng không có sự kiện */
export function buildCalendarMonths<T extends ApiTask>(startKey: string, endKey: string, events: CalendarEvent<T>[]): CalendarMonth<T>[] {
  const byDate = new Map<string, CalendarEvent<T>[]>();
  for (const event of events) {
    const key = toDateKey(event.at);
    if (key) byDate.set(key, [...(byDate.get(key) ?? []), event]);
  }
  const [startYear, startMonth] = startKey.split('-').map(Number);
  const [endYear, endMonth] = endKey.split('-').map(Number);
  const last = new Date(endYear, endMonth - 1, 1);
  const months: CalendarMonth<T>[] = [];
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
