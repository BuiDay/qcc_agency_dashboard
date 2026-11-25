'use client';

// Dữ liệu trang "Việc của tôi": task được giao cho tôi (mọi dự án) + tên dự án.
import { AcceptanceStatus, TaskStatusType } from '@qcc/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useAppShell } from '@/features/app-shell/components/app-shell';
import { useAuth } from '@/features/auth/auth-provider';
import { listProjects } from '@/features/projects/api/projects-api';
import { acceptTask, ApiTask, declineTask, listMyTasks, listTasksToReview, rescheduleTask, submitTask } from '@/features/tasks/api/tasks-api';
import { getErrorMessage } from '@/lib/errors';

export type DueGroup = 'overdue' | 'today' | 'upcoming' | 'no-date' | 'done';

/** Nhóm theo hạn để biết ngay hôm nay phải làm gì */
export function dueGroup(task: ApiTask): DueGroup {
  if (task.statusType === TaskStatusType.Done) return 'done';
  if (!task.dueDate) return 'no-date';
  const due = new Date(task.dueDate);
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (due < today) return 'overdue';
  return due.getTime() === today.getTime() ? 'today' : 'upcoming';
}

export function useMyTasks() {
  const { user } = useAuth();
  const { setTaskCount } = useAppShell();
  const [tasks, setTasks] = useState<ApiTask[]>([]);
  /** Task tôi là người duyệt và đang chờ duyệt nội bộ */
  const [toReview, setToReview] = useState<ApiTask[]>([]);
  const [projectNames, setProjectNames] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async (showLoading = true) => {
    if (!user?.id) return;
    if (showLoading) setLoading(true);
    setError('');
    try {
      const [myTasks, projects, reviewing] = await Promise.all([
        listMyTasks(user.id),
        listProjects(),
        listTasksToReview(user.id).catch(() => [] as ApiTask[]),
      ]);
      setTasks(myTasks);
      setToReview(reviewing.filter((task) => task.statusType === TaskStatusType.InternalReview));
      setProjectNames(new Map(projects.map((project) => [project._id, project.name])));
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = useMemo(() => tasks.filter((task) => task.statusType !== TaskStatusType.Done), [tasks]);
  const counts = {
    open: open.length,
    overdue: open.filter((task) => dueGroup(task) === 'overdue').length,
    today: open.filter((task) => dueGroup(task) === 'today').length,
    pending: open.filter((task) => task.acceptance.status === AcceptanceStatus.Pending).length,
    reviewing: open.filter((task) => task.statusType === TaskStatusType.InternalReview || task.statusType === TaskStatusType.ClientReview).length,
    revision: open.filter((task) => task.statusType === TaskStatusType.Revision).length,
    done: tasks.length - open.length,
  };

  // Số việc cần làm hiện cạnh "Việc của tôi" trên menu
  useEffect(() => {
    setTaskCount(counts.open);
  }, [counts.open, setTaskCount]);

  async function act(task: ApiTask, action: () => Promise<ApiTask>, success: string) {
    setBusyId(task._id);
    try {
      const updated = await action();
      setTasks((current) => current.map((item) => (item._id === updated._id ? updated : item)));
      toast.success(success);
      return true;
    } catch (actionError) {
      toast.error(getErrorMessage(actionError));
      await load(false);
      return false;
    } finally {
      setBusyId('');
    }
  }

  return {
    tasks, toReview, counts, loading, error, busyId, load,
    projectName: (projectId: string) => projectNames.get(projectId) ?? 'Dự án',
    accept: (task: ApiTask) => act(task, () => acceptTask(task._id), 'Đã tiếp nhận task'),
    decline: (task: ApiTask, reason: string) => act(task, () => declineTask(task._id, reason), 'Đã báo bận, Leader sẽ giao lại'),
    reschedule: (task: ApiTask, dueDate: string, reason: string) =>
      act(task, () => rescheduleTask(task._id, { dueDate, reason }), 'Đã gửi yêu cầu dời deadline, chờ Leader duyệt'),
    submit: (task: ApiTask, note: string) => act(task, () => submitTask(task._id, note), 'Đã nộp task để Leader duyệt'),
  };
}
