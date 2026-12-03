'use client';

// Dữ liệu + quyền + thao tác của trang chi tiết dự án. Không chứa giao diện.
import {
  AcceptanceStatus,
  ContentType,
  ProjectCycleStatus,
  STAFF_LOCKED_STATUSES,
  TaskStatusType,
  TaskType,
  WorkspaceRole,
} from '@qcc/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/auth-provider';
import {
  acceptProjectCycle,
  ApiProject,
  ApiCycleKpiTarget,
  ApiProjectCycle,
  ApiProjectTeamMember,
  confirmCycleKpi,
  createProjectCycle,
  getProject,
  getProjectCycles,
  getProjectTeam,
  requestCycleDelay,
  reviewCycleDelay,
  setCycleAcceptanceDate,
  updateCycleKpiTargets,
} from '@/features/projects/api/projects-api';
import {
  addAttachment,
  ApiTask,
  archiveTask,
  createTask,
  listProjectTasks,
  moveTask,
  pendingDueDateRequest,
  updateTask,
} from '@/features/tasks/api/tasks-api';
import { isOverdue } from '@/features/tasks/components/task-status';
import { cycleDateToIso, dateTimeToIso, dueDateToIso, toDateKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import { extractUrls } from '@/features/tasks/components/task-attachments';

export interface TaskDraft {
  title: string;
  description: string;
  ownerId: string;
  collaboratorIds: string[];
  /** YYYY-MM-DD */
  dueDate: string;
  taskType: TaskType;
  /** giá trị datetime-local */
  airAt: string;
  /** Loại nội dung của lịch lên bài ('' = chưa chọn) */
  contentType: ContentType | '';
  /** Task trước khi tạo "task tiếp theo" ('' = không liên kết) */
  previousTaskId: string;
  /** Link tài liệu dán khi tạo task (mỗi dòng 1 link) */
  links: string;
  /** Người duyệt nội bộ ('' = Leader dự án duyệt) */
  reviewerId: string;
}

export const EMPTY_DRAFT: TaskDraft = {
  title: '',
  description: '',
  ownerId: '',
  collaboratorIds: [],
  dueDate: '',
  taskType: TaskType.Normal,
  airAt: '',
  contentType: '',
  previousTaskId: '',
  links: '',
  reviewerId: '',
};

export type MovePosition = { afterTaskId?: string; beforeTaskId?: string };

/** Chạy thao tác: báo thành công/lỗi bằng toast, trả về true nếu thành công */
async function attempt(action: () => Promise<unknown>, success: string): Promise<boolean> {
  try {
    await action();
    toast.success(success);
    return true;
  } catch (error) {
    toast.error(getErrorMessage(error));
    return false;
  }
}

export function useProjectDetail(projectId: string) {
  const { member, user } = useAuth();
  const [project, setProject] = useState<ApiProject | null>(null);
  const [cycles, setCycles] = useState<ApiProjectCycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [team, setTeam] = useState<ApiProjectTeamMember[]>([]);
  const [tasks, setTasks] = useState<ApiTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [taskError, setTaskError] = useState('');
  const [busyTaskId, setBusyTaskId] = useState('');
  const [cycleSaving, setCycleSaving] = useState(false);
  const loadRequestId = useRef(0);

  /** Tải dự án, đợt, đội ngũ rồi task của đợt đang chọn. showLoading=false: tải ngầm sau thao tác. */
  const load = useCallback(async (showLoading = true, preferredCycleId?: string) => {
    const requestId = ++loadRequestId.current;
    const isLatest = () => requestId === loadRequestId.current;
    setTaskError('');
    if (showLoading) {
      setLoading(true);
      setPageError('');
    }
    try {
      const [projectData, projectCycles, projectTeam] = await Promise.all([
        getProject(projectId),
        getProjectCycles(projectId),
        getProjectTeam(projectId),
      ]);
      if (!isLatest()) return;
      // Ưu tiên: đợt vừa yêu cầu → đợt đang xem → đợt đang thực hiện → đợt mới nhất
      const cycle =
        projectCycles.find((item) => item._id === preferredCycleId) ??
        projectCycles.find((item) => item._id === selectedCycleId) ??
        projectCycles.find((item) => item.status === ProjectCycleStatus.Active) ??
        projectCycles[0];
      const cycleId = cycle?._id ?? '';
      setProject(projectData);
      setCycles(projectCycles);
      setTeam(projectTeam);
      if (cycleId !== selectedCycleId) setSelectedCycleId(cycleId);
      try {
        const projectTasks = await listProjectTasks(projectId, cycleId || undefined);
        if (isLatest()) setTasks(projectTasks);
      } catch (error) {
        if (!isLatest()) return;
        if (showLoading) setTasks([]);
        setTaskError(getErrorMessage(error));
      }
    } catch (error) {
      if (!isLatest()) return;
      if (showLoading) setPageError(getErrorMessage(error));
      else toast.error('Không thể tải dữ liệu mới nhất. Vui lòng thử lại.');
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [projectId, selectedCycleId]);

  useEffect(() => {
    void load();
  }, [load]);

  // ----- Quyền & dữ liệu suy ra -----
  const isAdmin = member?.role === WorkspaceRole.Admin;
  const isProjectLeader = Boolean(project && user && project.leaderIds.includes(user.id));
  /** Admin/Leader: quản lý task và thấy toàn bộ task; người khác chỉ thấy task giao cho mình */
  const canManageTasks = isAdmin || isProjectLeader;
  const visibleTasks = useMemo(
    () =>
      canManageTasks
        ? tasks
        : tasks.filter(
            (task) =>
              task.ownerId === user?.id ||
              task.reviewerId === user?.id ||
              (task.collaboratorIds ?? []).includes(user?.id ?? ''),
          ),
    [canManageTasks, tasks, user?.id],
  );
  const selectedCycle = cycles.find((cycle) => cycle._id === selectedCycleId) ?? null;
  const activeCycle = selectedCycle?.status === ProjectCycleStatus.Active ? selectedCycle : null;
  const hasActiveCycle = cycles.some((cycle) => cycle.status === ProjectCycleStatus.Active);
  /** Người giám sát dự án (Admin được gán): xác nhận dời hạn task đã quá hạn */
  const hasSupervisors = (project?.supervisorIds?.length ?? 0) > 0;
  const isSupervisor = Boolean(user?.id && project?.supervisorIds?.includes(user.id));
  /**
   * Mình có được xác nhận cuối việc dời hạn task quá hạn không (khớp backend):
   * người giám sát (trừ người phụ trách task); giám sát duy nhất là người phụ trách → Admin khác; không có giám sát → ai duyệt cũng được.
   * Không bao giờ là người phụ trách task.
   */
  const canConfirmFinal = (task: ApiTask) => {
    if (!user?.id || task.ownerId === user.id) return false;
    const supervisors = project?.supervisorIds ?? [];
    if (!supervisors.length) return true;
    const eligible = supervisors.filter((id) => id !== task.ownerId);
    return eligible.length ? eligible.includes(user.id) : isAdmin;
  };
  /** Đổi deadline task quá hạn (chưa báo bận) cần thêm bước xác nhận cuối – trừ khi chính mình xác nhận được */
  const dueDateNeedsSupervisor = (task: ApiTask) =>
    hasSupervisors && !canConfirmFinal(task) && isOverdue(task) && task.acceptance.status !== AcceptanceStatus.Declined;
  /** Lý do khoá ô deadline trong form sửa (null = sửa được) */
  const dueDateLock = (task: ApiTask): string | null =>
    pendingDueDateRequest(task)
      ? 'Đang có yêu cầu dời deadline chờ duyệt – xử lý yêu cầu trong chi tiết task.'
      : task.ownerId === user?.id && task.acceptance.status === AcceptanceStatus.Accepted
        ? 'Task của chính bạn: đổi deadline bằng nút "Xin dời deadline" để người khác duyệt.'
        : dueDateNeedsSupervisor(task)
        ? 'Task đã quá hạn: đổi deadline bằng nút "Dời deadline" để người giám sát xác nhận.'
        : null;
  /** Chỉ thao tác task khi đang xem đợt đang thực hiện */
  const canMutateTasks = Boolean(activeCycle);
  /** Người giao / duyệt / phối hợp được: mọi người trong dự án (Leader, thành viên, người giám sát), trừ tài khoản khách */
  const taskMembers = useMemo(() => team.filter((person) => person.role !== WorkspaceRole.Client), [team]);
  const teamById = useMemo(() => new Map(team.map((person) => [person.userId, person])), [team]);
  // Nghiệm thu tính trên toàn bộ task của đợt, không chỉ task đang hiển thị
  const incompleteCount = tasks.filter((task) => task.statusType !== TaskStatusType.Done).length;

  const memberName = useCallback(
    (userId: string) => teamById.get(userId)?.name ?? (userId === user?.id ? user.name : 'Thành viên dự án'),
    [teamById, user],
  );
  /** Vai trò workspace của thành viên dự án (để tô màu avatar) */
  const memberRole = (userId: string) => teamById.get(userId)?.role ?? null;
  const canMoveTask = (task: ApiTask) => canMutateTasks && (canManageTasks || task.ownerId === user?.id);
  const canMoveToStatus = (status: TaskStatusType) => canManageTasks || !STAFF_LOCKED_STATUSES.includes(status);

  // ----- Đợt dự án -----
  async function withCycleSaving(action: () => Promise<unknown>, success: string, preferredCycleId?: () => string) {
    setCycleSaving(true);
    const ok = await attempt(action, success);
    if (ok) await load(false, preferredCycleId?.());
    setCycleSaving(false);
    return ok;
  }

  function createCycle(input: { name: string; startDate: string; acceptanceDueDate: string; kpiTargets: ApiCycleKpiTarget[] }) {
    let createdId = '';
    return withCycleSaving(
      async () => {
        const created = await createProjectCycle(projectId, {
          name: input.name,
          startDate: cycleDateToIso(input.startDate) ?? '',
          acceptanceDueDate: cycleDateToIso(input.acceptanceDueDate) ?? '',
          kpiTargets: input.kpiTargets,
        });
        createdId = created._id;
        setSelectedCycleId(created._id);
      },
      'Đã tạo đợt mới và các task báo cáo cho Leader.',
      () => createdId,
    );
  }

  const requestDelay = (reason: string) =>
    activeCycle
      ? withCycleSaving(() => requestCycleDelay(projectId, activeCycle._id, reason), 'Đã gửi lý do trễ và thông báo Admin.')
      : Promise.resolve(false);

  const reviewDelay = (requestId: string, approved: boolean, note: string) =>
    selectedCycle
      ? withCycleSaving(
          () => reviewCycleDelay(projectId, selectedCycle._id, requestId, approved, note),
          approved ? 'Đã duyệt yêu cầu gia hạn.' : 'Đã từ chối yêu cầu gia hạn.',
        )
      : Promise.resolve(false);

  const setDelayDate = (requestId: string, dateKey: string) =>
    activeCycle
      ? withCycleSaving(
          () => setCycleAcceptanceDate(projectId, activeCycle._id, requestId, cycleDateToIso(dateKey) ?? ''),
          'Đã cập nhật hạn nghiệm thu mới.',
        )
      : Promise.resolve(false);

  const updateKpiTargets = (kpiTargets: ApiCycleKpiTarget[]) =>
    activeCycle
      ? withCycleSaving(() => updateCycleKpiTargets(projectId, activeCycle._id, kpiTargets), 'Đã cập nhật KPI đợt.')
      : Promise.resolve(false);

  const confirmKpi = (note: string) =>
    selectedCycle
      ? withCycleSaving(() => confirmCycleKpi(projectId, selectedCycle._id, note), 'Đã chốt KPI đợt.')
      : Promise.resolve(false);

  const acceptCycle = (note: string) =>
    activeCycle && incompleteCount === 0
      ? withCycleSaving(() => acceptProjectCycle(projectId, activeCycle._id, note), 'Đợt đã được nghiệm thu và lưu báo cáo.')
      : Promise.resolve(false);

  // ----- Task -----
  /** Đặt task trả về từ API vào danh sách (giữ task dù lần tải ngầm sau đó lỗi/thiếu) */
  const upsertTask = (updated: ApiTask) =>
    setTasks((current) =>
      current.some((task) => task._id === updated._id)
        ? current.map((task) => (task._id === updated._id ? updated : task))
        : [updated, ...current],
    );

  /** Tạo/sửa task từ form. Trả về task đã lưu, hoặc null nếu lỗi. */
  async function saveTask(draft: TaskDraft, editing: ApiTask | null): Promise<ApiTask | null> {
    if (!canMutateTasks || !draft.title.trim() || !draft.ownerId) return null;
    const airAt = dateTimeToIso(draft.airAt);
    if (draft.taskType === TaskType.Publication && !draft.contentType) {
      toast.error('Lịch lên bài cần chọn loại nội dung: Post hoặc Video.');
      return null;
    }
    if (draft.taskType === TaskType.Publication && !airAt) {
      toast.error('Lịch lên bài cần có ngày và giờ air.');
      return null;
    }
    const dueDate = dueDateToIso(draft.dueDate);
    const activeIds = new Set(taskMembers.filter((person) => person.active).map((person) => person.userId));
    const collaboratorIds = draft.collaboratorIds.filter((id) => id !== draft.ownerId && activeIds.has(id));
    const publication =
      draft.taskType === TaskType.Publication && airAt ? { airAt, ...(draft.contentType ? { contentType: draft.contentType } : {}) } : {};
    try {
      const saved = editing
        ? await updateTask(editing._id, {
            title: draft.title.trim(),
            description: draft.description.trim(),
            ...(draft.ownerId !== editing.ownerId ? { ownerId: draft.ownerId } : {}),
            ...((draft.reviewerId || undefined) !== editing.reviewerId ? { reviewerId: draft.reviewerId || null } : {}),
            collaboratorIds,
            // Chỉ gửi khi đổi ngày (tránh ghi lịch sử deadline thừa)
            ...(draft.dueDate !== toDateKey(editing.dueDate) ? { dueDate: dueDate ?? null } : {}),
            taskType: draft.taskType,
            ...publication,
          })
        : await createTask({
            title: draft.title.trim(),
            description: draft.description.trim() || undefined,
            projectId,
            ownerId: draft.ownerId,
            ...(draft.reviewerId ? { reviewerId: draft.reviewerId } : {}),
            collaboratorIds,
            taskType: draft.taskType,
            ...(dueDate ? { dueDate } : {}),
            ...publication,
            ...(draft.previousTaskId ? { previousTaskId: draft.previousTaskId } : {}),
          });
      toast.success(
        editing
          ? 'Đã cập nhật task'
          : canManageTasks || saved.ownerId === user?.id
            ? 'Đã tạo task'
            : `Đã tạo task và giao cho ${memberName(saved.ownerId)}.`,
      );
      // Task mới: đính kèm các link đã dán trong form
      const urls = editing ? [] : extractUrls(draft.links);
      let attached = 0;
      for (const url of urls) {
        try {
          await addAttachment(saved._id, { url });
          attached += 1;
        } catch {
          // Báo chung bên dưới, task vẫn được tạo
        }
      }
      if (attached < urls.length) toast.error(`Không đính kèm được ${urls.length - attached} link. Mở task để thêm lại.`);
      const withLinks = attached ? { ...saved, attachmentCount: (saved.attachmentCount ?? 0) + attached } : saved;
      upsertTask(withLinks);
      await load(false, saved.cycleId);
      upsertTask(withLinks);
      return withLinks;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return null;
    }
  }

  /** Thao tác quy trình (tiếp nhận, báo bận, nộp, duyệt...). Trả về task mới hoặc null. */
  async function runTaskAction(taskId: string, action: () => Promise<ApiTask>, success: string) {
    setBusyTaskId(taskId);
    try {
      const updated = await action();
      upsertTask(updated);
      toast.success(success);
      await load(false);
      upsertTask(updated);
      return updated;
    } catch (error) {
      toast.error(getErrorMessage(error));
      await load(false);
      return null;
    } finally {
      setBusyTaskId('');
    }
  }

  /** Kéo thả / đổi trạng thái: cập nhật ngay trên giao diện, lỗi thì trả về chỗ cũ */
  async function move(task: ApiTask, statusType: TaskStatusType, position: MovePosition = {}) {
    if (!canMoveTask(task)) {
      toast.error('Bạn chỉ có thể di chuyển task được giao cho mình.');
      return;
    }
    if (!canMoveToStatus(statusType)) {
      toast.error('Bạn chưa thể chuyển task tới cột này.');
      return;
    }
    if (task.statusType === statusType && !position.afterTaskId && !position.beforeTaskId) return;
    const previous = tasks;
    setTasks((current) => current.map((item) => (item._id === task._id ? { ...item, statusType } : item)));
    setBusyTaskId(task._id);
    try {
      upsertTask(await moveTask(task._id, statusType, position));
    } catch (error) {
      setTasks(previous);
      toast.error(getErrorMessage(error));
    } finally {
      setBusyTaskId('');
    }
  }

  /** Cập nhật số link / bình luận trên thẻ sau khi thay đổi trong chi tiết task */
  const setAttachmentCount = (taskId: string, count: number) =>
    setTasks((current) => current.map((task) => (task._id === taskId ? { ...task, attachmentCount: count } : task)));
  const setCommentCount = (taskId: string, count: number) =>
    setTasks((current) => current.map((task) => (task._id === taskId ? { ...task, commentCount: count } : task)));
  /** Vai trò để tô màu avatar; người đang đăng nhập (VD Admin không thuộc đội) lấy từ phiên */
  const roleOf = (userId: string) => memberRole(userId) ?? (userId === user?.id ? member?.role ?? null : null);

  async function archive(task: ApiTask) {
    setBusyTaskId(task._id);
    const ok = await attempt(() => archiveTask(task._id), 'Đã lưu trữ task');
    if (ok) await load(false);
    setBusyTaskId('');
    return ok;
  }

  return {
    // dữ liệu
    hasSupervisors, isSupervisor, canConfirmFinal, dueDateNeedsSupervisor, dueDateLock,
    project, cycles, team, tasks, visibleTasks, taskMembers, loading, pageError, taskError,
    selectedCycle, selectedCycleId, setSelectedCycleId, activeCycle, hasActiveCycle, incompleteCount,
    busyTaskId, cycleSaving, currentUserId: user?.id, currentUserName: user?.name,
    // quyền
    isAdmin, isProjectLeader, canManageTasks, canMutateTasks, canMoveTask, canMoveToStatus,
    // tiện ích
    memberName, memberRole, load,
    // thao tác
    createCycle, requestDelay, reviewDelay, setDelayDate, acceptCycle, updateKpiTargets, confirmKpi,
    saveTask, runTaskAction, move, archive, setAttachmentCount, setCommentCount, roleOf,
  };
}

export type ProjectDetail = ReturnType<typeof useProjectDetail>;
