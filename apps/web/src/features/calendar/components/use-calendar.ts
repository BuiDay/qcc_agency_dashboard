'use client';

// Dữ liệu lịch tổng: tải theo tháng đang xem, lọc phía giao diện (dự án / người / loại / việc của tôi).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { WorkspaceRole } from '@qcc/shared';
import { useAuth } from '@/features/auth/auth-provider';
import { CalendarTask, listCalendarTasks } from '@/features/calendar/api/calendar-api';
import { buildCalendarMonths, CalendarFilter, taskEvents } from '@/features/tasks/lib/calendar-grid';
import { localDateKey, todayKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';

export const ALL = '__all__';

/** "2026-11" → [ngày đầu, ngày cuối] của tháng (giờ máy) */
function monthRange(monthKey: string) {
  const [year, month] = monthKey.split('-').map(Number);
  return { from: new Date(year, month - 1, 1, 0, 0, 0), to: new Date(year, month, 0, 23, 59, 59, 999) };
}

function shiftMonth(monthKey: string, delta: number) {
  const [year, month] = monthKey.split('-').map(Number);
  return localDateKey(new Date(year, month - 1 + delta, 1)).slice(0, 7);
}

export function useCalendar() {
  const { user, member } = useAuth();
  /** Lịch tổng chỉ dành cho Admin */
  const allowed = member?.role === WorkspaceRole.Admin;
  const [monthKey, setMonthKey] = useState(() => todayKey().slice(0, 7));
  const [tasks, setTasks] = useState<CalendarTask[] | null>(null);
  const [error, setError] = useState('');
  const [kind, setKind] = useState<CalendarFilter>('all');
  const [projectId, setProjectId] = useState(ALL);
  const [ownerId, setOwnerId] = useState(ALL);
  const [mine, setMine] = useState(false);

  const load = useCallback(() => {
    if (!allowed) return;
    const { from, to } = monthRange(monthKey);
    setTasks(null);
    setError('');
    listCalendarTasks(from, to)
      .then(setTasks)
      .catch((loadError) => setError(getErrorMessage(loadError)));
  }, [monthKey, allowed]);
  useEffect(load, [load]);

  // Lựa chọn lọc lấy từ dữ liệu tháng đang xem
  const projects = useMemo(
    () => [...new Map((tasks ?? []).map((task) => [task.projectId, task.projectName])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi')),
    [tasks],
  );
  const owners = useMemo(
    () => [...new Map((tasks ?? []).map((task) => [task.ownerId, task.ownerName])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'vi')),
    [tasks],
  );

  const filtered = useMemo(
    () =>
      (tasks ?? []).filter(
        (task) =>
          (projectId === ALL || task.projectId === projectId) &&
          (ownerId === ALL || task.ownerId === ownerId) &&
          (!mine || task.ownerId === user?.id),
      ),
    [tasks, projectId, ownerId, mine, user?.id],
  );
  const events = useMemo(() => taskEvents(filtered, kind), [filtered, kind]);
  const month = useMemo(() => {
    const { from, to } = monthRange(monthKey);
    return buildCalendarMonths(localDateKey(from), localDateKey(to), events)[0];
  }, [monthKey, events]);

  const filtersActive = projectId !== ALL || ownerId !== ALL || mine || kind !== 'all';

  return {
    allowed, monthKey, month, events, loading: tasks === null && !error, error, reload: load,
    hasAny: Boolean(tasks?.length),
    prev: () => setMonthKey((key) => shiftMonth(key, -1)),
    next: () => setMonthKey((key) => shiftMonth(key, 1)),
    goToday: () => setMonthKey(todayKey().slice(0, 7)),
    isCurrentMonth: monthKey === todayKey().slice(0, 7),
    kind, setKind, projectId, setProjectId, ownerId, setOwnerId, mine, setMine,
    projects, owners, filtersActive,
    clearFilters: () => { setKind('all'); setProjectId(ALL); setOwnerId(ALL); setMine(false); },
  };
}

export type CalendarState = ReturnType<typeof useCalendar>;
