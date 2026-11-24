'use client';

// Dữ liệu trang danh sách dự án.
// Admin: mọi dự án (kể cả lưu trữ) + danh sách nhân sự để phân công.
// Người khác: dự án mình làm Leader hoặc có task được giao.
import { WorkspaceRole } from '@qcc/shared';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/auth-provider';
import { listMembers, WorkspaceMember } from '@/features/members/api/members-api';
import {
  addProjectMembers,
  ApiProject,
  archiveProject,
  createProject,
  listProjects,
  restoreProject,
  updateProject,
} from '@/features/projects/api/projects-api';
import { listMyTasks } from '@/features/tasks/api/tasks-api';
import { getErrorMessage } from '@/lib/errors';

export interface ProjectInput {
  name: string;
  serviceType: string;
  leaderIds: string[];
  memberIds: string[];
  supervisorIds: string[];
}

export function useProjects() {
  const { member, user } = useAuth();
  const isAdmin = member?.role === WorkspaceRole.Admin;
  const userId = user?.id;
  const [projects, setProjects] = useState<ApiProject[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!isAdmin && !userId) return;
    setLoading(true);
    setError('');
    try {
      const [projectList, memberList, myTasks] = await Promise.all([
        listProjects(isAdmin),
        isAdmin ? listMembers() : Promise.resolve([]),
        isAdmin || !userId ? Promise.resolve([]) : listMyTasks(userId),
      ]);
      const assigned = new Set(myTasks.map((task) => task.projectId));
      setProjects(
        isAdmin
          ? projectList
          : projectList.filter((project) => project.leaderIds.includes(userId ?? '') || assigned.has(project._id)),
      );
      setMembers(memberList.filter((item) => item.active));
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Chạy thao tác, báo kết quả, tải lại. Trả về true nếu thành công. */
  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await load();
      return true;
    } catch (actionError) {
      toast.error(getErrorMessage(actionError));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const clean = (input: ProjectInput) => ({ ...input, name: input.name.trim(), serviceType: input.serviceType.trim() || undefined });

  return {
    projects, members, loading, error, busy, isAdmin, userId, load,
    create: (input: ProjectInput) => run(() => createProject(clean(input)), 'Đã tạo dự án'),
    update: (id: string, input: ProjectInput) => {
      const { name, serviceType, leaderIds, supervisorIds } = clean(input);
      return run(() => updateProject(id, { name, serviceType, leaderIds, supervisorIds }), 'Đã cập nhật dự án');
    },
    addMembers: (id: string, memberIds: string[]) => run(() => addProjectMembers(id, memberIds), 'Đã thêm thành viên'),
    archive: (project: ApiProject) => run(() => archiveProject(project._id), 'Đã lưu trữ dự án'),
    restore: (project: ApiProject) => run(() => restoreProject(project._id), 'Đã khôi phục dự án'),
  };
}

export type ProjectsState = ReturnType<typeof useProjects>;
