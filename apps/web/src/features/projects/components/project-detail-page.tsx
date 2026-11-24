'use client';

import {
  AcceptanceStatus,
  CycleDelayStatus,
  ProjectCycleStatus,
  TaskReviewResult,
  TaskStatusType,
  TaskType,
  WorkspaceRole,
} from '@qcc/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  DragEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@/features/auth/auth-provider';
import {
  ApiProject,
  ApiProjectTeamMember,
  ApiProjectCycle,
  acceptProjectCycle,
  createProjectCycle,
  getProject,
  getProjectCycles,
  getProjectTeam,
  requestCycleDelay,
  reviewCycleDelay,
  setCycleAcceptanceDate,
} from '@/features/projects/api/projects-api';
import {
  acceptTask,
  ApiTask,
  archiveTask,
  createTask,
  declineTask,
  getTask,
  listProjectTasks,
  moveTask,
  reviewClientTask,
  reviewTask,
  submitTask,
  updateTask,
} from '@/features/tasks/api/tasks-api';
import { STAFF_LOCKED_STATUSES, SUBMITTABLE_STATUSES, TASK_STATUS_ORDER } from '@qcc/shared';
import { TASK_STATUS_LABELS as statusLabels } from '@/lib/labels';

const taskStatuses = TASK_STATUS_ORDER;

interface TaskDraft {
  title: string;
  description: string;
  ownerId: string;
  collaboratorIds: string[];
  dueDate: string;
  taskType: TaskType;
  airAt: string;
  /** Task trước khi tạo "task tiếp theo" ('' = không liên kết) */
  previousTaskId: string;
}

const emptyDraft: TaskDraft = {
  title: '',
  description: '',
  ownerId: '',
  collaboratorIds: [],
  dueDate: '',
  taskType: TaskType.Normal,
  airAt: '',
  previousTaskId: '',
};

function todayInput(): string {
  const date = new Date();
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function tomorrowInput(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function nextMonthEndInput(): string {
  const date = new Date();
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 2, 0);
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${lastDay.getFullYear()}-${pad(lastDay.getMonth() + 1)}-${pad(lastDay.getDate())}`;
}

function getErrorMessage(error: unknown): string {
  const code = error instanceof Error ? error.message : '';
  const messages: Record<string, string> = {
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    INVALID_TASK_TRANSITION: 'Task chưa thể chuyển ở bước hiện tại.',
    TASK_COLUMN_LOCKED: 'Bạn chưa thể chuyển task tới cột này.',
    NOT_FOUND: 'Dự án hoặc task không còn khả dụng.',
    VALIDATION_FAILED: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.',
    REQUEST_FAILED: 'Không thể kết nối tới máy chủ. Vui lòng thử lại.',
    PROJECT_CYCLE_ACTIVE_EXISTS: 'Dự án đang có một đợt chưa nghiệm thu.',
    PROJECT_CYCLE_REQUIRED: 'Tạo hoặc mở đợt đang thực hiện trước khi tạo task.',
    PROJECT_CYCLE_DATE_OUT_OF_RANGE: 'Ngày hoàn thành và ngày air phải nằm trong thời hạn đợt.',
    PROJECT_CYCLE_TASKS_INCOMPLETE: 'Cần hoàn thành toàn bộ task trước khi nghiệm thu.',
    PROJECT_CYCLE_NO_TASKS_TO_DELAY: 'Không có task chưa hoàn thành để xin delay.',
    PROJECT_CYCLE_DELAY_NOT_DUE: 'Chỉ gửi yêu cầu delay từ ngày đến hạn nghiệm thu.',
    PROJECT_CYCLE_DELAY_PENDING: 'Yêu cầu delay đang chờ xử lý.',
    PROJECT_CYCLE_DELAY_NOT_APPROVED: 'Chỉ chọn hạn mới sau khi Admin duyệt.',
  };
  return messages[code] || code || 'Đã xảy ra lỗi. Vui lòng thử lại.';
}

function toDateInput(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function localDateKey(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toDueDate(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function toCycleDate(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function toAirAt(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function toDateTimeInput(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDueDate(value?: string): string {
  if (!value) return 'Chưa đặt hạn';
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function formatDateTime(value?: string): string {
  if (!value) return 'Chưa đặt';
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function isOverdue(task: ApiTask): boolean {
  if (!task.dueDate || task.statusType === TaskStatusType.Done) return false;
  const due = new Date(task.dueDate);
  const today = new Date();
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  return due < today;
}

function getInitial(name: string): string {
  return name.trim().slice(0, 1).toLocaleUpperCase('vi') || '?';
}

export function ProjectDetailPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const { member: currentMember, user: currentUser } = useAuth();
  const [project, setProject] = useState<ApiProject | null>(null);
  const [cycles, setCycles] = useState<ApiProjectCycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [team, setTeam] = useState<ApiProjectTeamMember[]>([]);
  const [tasks, setTasks] = useState<ApiTask[]>([]);
  const [loading, setLoading] = useState(true);
  const loadRequestId = useRef(0);
  const [pageError, setPageError] = useState('');
  const [taskError, setTaskError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [panelMode, setPanelMode] = useState<'detail' | 'create' | 'edit' | null>(null);
  const [draft, setDraft] = useState<TaskDraft>(emptyDraft);
  const [declineReason, setDeclineReason] = useState('');
  const [submissionNote, setSubmissionNote] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [busyTaskId, setBusyTaskId] = useState('');
  const [saving, setSaving] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState('');
  const [dragOverStatus, setDragOverStatus] = useState<TaskStatusType | null>(null);
  const [viewMode, setViewMode] = useState<'board' | 'calendar'>('board');
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [calendarFilter, setCalendarFilter] = useState<'all' | 'due' | 'air'>('all');
  const [cycleName, setCycleName] = useState('');
  const [cycleStartDate, setCycleStartDate] = useState(todayInput);
  const [cycleDueDate, setCycleDueDate] = useState(nextMonthEndInput);
  const [cycleSaving, setCycleSaving] = useState(false);
  const [delayReason, setDelayReason] = useState('');
  const [delayDateDrafts, setDelayDateDrafts] = useState<Record<string, string>>({});
  const [delayNotes, setDelayNotes] = useState<Record<string, string>>({});
  const [cycleNote, setCycleNote] = useState('');

  const load = useCallback(async (
    showLoading = true,
    preferredCycleId?: string,
  ) => {
    const requestId = ++loadRequestId.current;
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
      if (requestId !== loadRequestId.current) return;
      const currentCycle = projectCycles.find((cycle) => cycle._id === preferredCycleId) ??
        projectCycles.find((cycle) => cycle._id === selectedCycleId) ??
        projectCycles.find((cycle) => cycle.status === ProjectCycleStatus.Active) ??
        projectCycles[0];
      const cycleId = currentCycle?._id ?? '';
      setProject(projectData);
      setCycles(projectCycles);
      if (cycleId !== selectedCycleId) setSelectedCycleId(cycleId);
      setTeam(projectTeam);
      try {
        const projectTasks = await listProjectTasks(projectId, cycleId || undefined);
        if (requestId !== loadRequestId.current) return;
        setTasks(projectTasks);
      } catch (error) {
        if (requestId !== loadRequestId.current) return;
        if (showLoading) setTasks([]);
        setTaskError(getErrorMessage(error));
      }
    } catch (error) {
      if (requestId !== loadRequestId.current) return;
      const message = getErrorMessage(error);
      if (showLoading) setPageError(message);
      else setNotice('Không thể tải dữ liệu mới nhất. Vui lòng thử lại.');
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  }, [projectId, selectedCycleId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const isAdmin = currentMember?.role === WorkspaceRole.Admin;
  const isProjectLeader = Boolean(
    project && currentUser && project.leaderIds.includes(currentUser.id),
  );
  const canManageTasks = isAdmin || isProjectLeader;
  const canSeeAllProjectTasks = isAdmin || isProjectLeader;
  const visibleTasks = useMemo(
    () => canSeeAllProjectTasks
      ? tasks
      : tasks.filter((task) => task.ownerId === currentUser?.id),
    [canSeeAllProjectTasks, currentUser?.id, tasks],
  );
  const selectedOwnerFilter = canSeeAllProjectTasks ? ownerFilter : 'all';
  const selectedCycle = cycles.find((cycle) => cycle._id === selectedCycleId) ?? null;
  const cycleStartKey = selectedCycle ? toDateInput(selectedCycle.startDate) : '';
  const cycleEndKey = selectedCycle ? toDateInput(selectedCycle.acceptanceDueDate) : '';
  const activeCycle = selectedCycle?.status === ProjectCycleStatus.Active
    ? selectedCycle
    : null;
  const hasActiveCycle = cycles.some(
    (cycle) => cycle.status === ProjectCycleStatus.Active,
  );
  const canMutateTasks = Boolean(activeCycle);
  const taskMembers = useMemo(
    () => team.filter((person) =>
      person.role !== WorkspaceRole.Admin && person.role !== WorkspaceRole.Client,
    ),
    [team],
  );
  const teamById = useMemo(
    () => new Map(team.map((person) => [person.userId, person])),
    [team],
  );
  const activeTask = visibleTasks.find((task) => task._id === activeTaskId) ?? null;
  // Chuỗi task: task nối tiếp task đang mở (trong đợt đang xem)
  const nextTasks = activeTask
    ? visibleTasks.filter((task) => task.previousTaskId === activeTask._id)
    : [];
  // Task trước có thể thuộc đợt khác → tải riêng để lấy tên
  const [linkedTasks, setLinkedTasks] = useState<Record<string, ApiTask>>({});
  const missingLinkedId = [activeTask?.previousTaskId, panelMode === 'create' ? draft.previousTaskId : '']
    .find((id): id is string => Boolean(id) && !tasks.some((task) => task._id === id) && !linkedTasks[id as string]);
  useEffect(() => {
    if (!missingLinkedId) return;
    getTask(missingLinkedId)
      .then((task) => setLinkedTasks((current) => ({ ...current, [task._id]: task })))
      .catch(() => undefined);
  }, [missingLinkedId]);
  function linkedTaskTitle(taskId: string): string {
    return tasks.find((task) => task._id === taskId)?.title ?? linkedTasks[taskId]?.title ?? 'Task trước';
  }

  const normalizedSearch = search.trim().toLocaleLowerCase('vi');
  const filteredTasks = useMemo(
    () => visibleTasks.filter((task) => {
      const matchesSearch = task.title.toLocaleLowerCase('vi').includes(normalizedSearch);
      const matchesOwner =
        selectedOwnerFilter === 'all' || task.ownerId === selectedOwnerFilter;
      return matchesSearch && matchesOwner;
    }),
    [normalizedSearch, selectedOwnerFilter, visibleTasks],
  );
  const completedCount = visibleTasks.filter(
    (task) => task.statusType === TaskStatusType.Done,
  ).length;
  const overdueCount = visibleTasks.filter(isOverdue).length;
  const pendingCount = visibleTasks.filter((task) =>
    task.acceptance.status === AcceptanceStatus.Pending &&
    task.statusType !== TaskStatusType.Done,
  ).length;
  const progress = visibleTasks.length
    ? Math.round((completedCount / visibleTasks.length) * 100)
    : 0;
  const calendarEvents = useMemo(
    () => visibleTasks.flatMap((task) => [
      ...(task.dueDate && calendarFilter !== 'air'
        ? [{ task, kind: 'due' as const, at: task.dueDate }]
        : []),
      ...(task.taskType === TaskType.Publication && task.airAt && calendarFilter !== 'due'
        ? [{ task, kind: 'air' as const, at: task.airAt }]
        : []),
    ]),
    [calendarFilter, visibleTasks],
  );
  const filteredCalendarEvents = useMemo(
    () => calendarEvents.filter(({ task }) =>
      task.title.toLocaleLowerCase('vi').includes(normalizedSearch) &&
      (selectedOwnerFilter === 'all' || task.ownerId === selectedOwnerFilter),
    ),
    [calendarEvents, normalizedSearch, selectedOwnerFilter],
  );
  const calendarMonths = useMemo(() => {
    if (!selectedCycle || !cycleStartKey || !cycleEndKey) return [];
    const [startYear, startMonth] = cycleStartKey.split('-').map(Number);
    const [endYear, endMonth] = cycleEndKey.split('-').map(Number);
    const lastMonth = new Date(endYear, endMonth - 1, 1);
    const calendarEventsByDate = new Map<string, typeof filteredCalendarEvents>();
    for (const event of filteredCalendarEvents) {
      const key = toDateInput(event.at);
      if (!key) continue;
      const dayEvents = calendarEventsByDate.get(key) ?? [];
      dayEvents.push(event);
      calendarEventsByDate.set(key, dayEvents);
    }
    const months = [];

    for (
      let monthStart = new Date(startYear, startMonth - 1, 1);
      monthStart <= lastMonth;
      monthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1)
    ) {
      const monthEnd = new Date(
        monthStart.getFullYear(),
        monthStart.getMonth() + 1,
        0,
      );
      const firstWeekdayOffset = (monthStart.getDay() + 6) % 7;
      const weekCount = Math.ceil(
        (firstWeekdayOffset + monthEnd.getDate()) / 7,
      );
      const gridStart = new Date(monthStart);
      gridStart.setDate(1 - firstWeekdayOffset);
      const days = Array.from({ length: weekCount * 7 }, (_, index) => {
        const date = new Date(gridStart);
        date.setDate(gridStart.getDate() + index);
        const key = localDateKey(date);
        const inMonth = date.getMonth() === monthStart.getMonth();
        const inCycle = inMonth && key >= cycleStartKey && key <= cycleEndKey;
        return {
          date,
          key,
          inMonth,
          inCycle,
          events: inCycle ? calendarEventsByDate.get(key) ?? [] : [],
        };
      });

      months.push({
        key: localDateKey(monthStart).slice(0, 7),
        label: `Tháng ${monthStart.getMonth() + 1} · ${monthStart.getFullYear()}`,
        days,
      });
    }

    return months;
  }, [cycleEndKey, cycleStartKey, filteredCalendarEvents, selectedCycle]);
  const calendarMonthKey = localDateKey(new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1,
  )).slice(0, 7);
  const todayKey = todayInput();
  const selectedCalendarMonth = calendarMonths.find(
    (month) => month.key === calendarMonthKey,
  ) ?? calendarMonths.find((month) => month.key === todayKey.slice(0, 7)) ??
    calendarMonths[0] ?? null;
  const selectedCalendarMonthIndex = selectedCalendarMonth
    ? calendarMonths.indexOf(selectedCalendarMonth)
    : -1;
  const canNavigatePrevious = selectedCalendarMonthIndex > 0;
  const canNavigateNext =
    selectedCalendarMonthIndex >= 0 &&
    selectedCalendarMonthIndex < calendarMonths.length - 1;
  const todayIsInCycle = Boolean(
    selectedCycle && todayKey >= cycleStartKey && todayKey <= cycleEndKey,
  );
  const formatCycleDate = (key: string) => {
    const [year, month, day] = key.split('-').map(Number);
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  };
  const hasCalendarEvents = calendarEvents.length > 0;
  const hasFilteredCalendarEvents = filteredCalendarEvents.length > 0;
  const projectLeaderCount = project
    ? team.filter((person) => project.leaderIds.includes(person.userId)).length
    : 0;
  // Nghiệm thu cần tính toàn bộ task của đợt, không chỉ task đang hiển thị.
  const incompleteCount = tasks.filter(
    (task) => task.statusType !== TaskStatusType.Done,
  ).length;
  const lastDelayRequest = selectedCycle?.delayRequests.at(-1);
  const delayDue = Boolean(
    activeCycle &&
    Date.now() >= new Date(activeCycle.acceptanceDueDate).getTime(),
  );

  function memberName(userId: string): string {
    return teamById.get(userId)?.name ??
      (userId === currentUser?.id ? currentUser.name : 'Thành viên dự án');
  }

  function canMoveTask(task: ApiTask): boolean {
    return canMutateTasks &&
      (canManageTasks || task.ownerId === currentUser?.id);
  }

  function canMoveToStatus(status: TaskStatusType): boolean {
    return canManageTasks || !STAFF_LOCKED_STATUSES.includes(status);
  }

  /** Tạo task nối tiếp (VD: brief xong → task design): điền sẵn tên và nội dung brief */
  function openNextTask(from: ApiTask) {
    setActiveTaskId(null);
    setDraft({
      ...emptyDraft,
      title: from.title,
      description: from.description,
      ownerId: taskMembers.find((person) => person.active && person.userId !== from.ownerId)?.userId ?? '',
      previousTaskId: from._id,
    });
    setPanelMode('create');
  }

  function openCreateTask() {
    setActiveTaskId(null);
    setDraft({ ...emptyDraft, ownerId: taskMembers.find((person) => person.active)?.userId ?? '' });
    setPanelMode('create');
  }

  function openTask(task: ApiTask) {
    setActiveTaskId(task._id);
    setPanelMode('detail');
    setDeclineReason('');
    setSubmissionNote('');
    setReviewNote('');
  }

  function editTask(task: ApiTask) {
    setDraft({
      title: task.title,
      description: task.description,
      ownerId: task.ownerId,
      collaboratorIds: task.collaboratorIds ?? [],
      dueDate: toDateInput(task.dueDate),
      taskType: task.taskType ?? TaskType.Normal,
      airAt: toDateTimeInput(task.airAt),
      previousTaskId: task.previousTaskId ?? '',
    });
    setPanelMode('edit');
  }

  function closePanel() {
    if (saving || busyTaskId) return;
    setPanelMode(null);
    setActiveTaskId(null);
  }

  async function submitCycle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project || !cycleName.trim() || !cycleStartDate || !cycleDueDate) return;
    setCycleSaving(true);
    try {
      const created = await createProjectCycle(project._id, {
        name: cycleName.trim(),
        startDate: toCycleDate(cycleStartDate) ?? '',
        acceptanceDueDate: toCycleDate(cycleDueDate) ?? '',
      });
      setCycleName('');
      setSelectedCycleId(created._id);
      setNotice('Đã tạo đợt mới và các task báo cáo cho Leader.');
      await load(false, created._id);
    } catch (error) {
      setNotice(getErrorMessage(error));
    } finally {
      setCycleSaving(false);
    }
  }

  async function submitDelayRequest() {
    if (!project || !activeCycle || !delayReason.trim()) return;
    setCycleSaving(true);
    try {
      await requestCycleDelay(project._id, activeCycle._id, delayReason.trim());
      setDelayReason('');
      setNotice('Đã gửi lý do trễ và thông báo Admin.');
      await load(false);
    } catch (error) {
      setNotice(getErrorMessage(error));
    } finally {
      setCycleSaving(false);
    }
  }

  async function handleDelayReview(
    requestId: string,
    approved: boolean,
  ) {
    if (!project || !selectedCycle) return;
    const note = delayNotes[requestId]?.trim() ?? '';
    if (!approved && !note) {
      setNotice('Vui lòng nhập lý do từ chối.');
      return;
    }
    setCycleSaving(true);
    try {
      await reviewCycleDelay(
        project._id,
        selectedCycle._id,
        requestId,
        approved,
        note,
      );
      setNotice(approved ? 'Đã duyệt yêu cầu gia hạn.' : 'Đã từ chối yêu cầu gia hạn.');
      await load(false);
    } catch (error) {
      setNotice(getErrorMessage(error));
    } finally {
      setCycleSaving(false);
    }
  }

  async function saveDelayedDate(requestId: string) {
    if (!project || !activeCycle) return;
    const date = delayDateDrafts[requestId];
    if (!date) {
      setNotice('Vui lòng chọn ngày nghiệm thu mới.');
      return;
    }
    setCycleSaving(true);
    try {
      await setCycleAcceptanceDate(
        project._id,
        activeCycle._id,
        requestId,
        toCycleDate(date) ?? '',
      );
      setNotice('Đã cập nhật hạn nghiệm thu mới.');
      await load(false);
    } catch (error) {
      setNotice(getErrorMessage(error));
    } finally {
      setCycleSaving(false);
    }
  }

  async function acceptSelectedCycle() {
    if (!project || !activeCycle || incompleteCount > 0) return;
    setCycleSaving(true);
    try {
      await acceptProjectCycle(project._id, activeCycle._id, cycleNote.trim());
      setNotice('Đợt đã được nghiệm thu và lưu báo cáo.');
      await load(false);
    } catch (error) {
      setNotice(getErrorMessage(error));
    } finally {
      setCycleSaving(false);
    }
  }

  async function submitTaskForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project || !canMutateTasks || !draft.title.trim() || !draft.ownerId) return;
    const airAt = toAirAt(draft.airAt);
    if (draft.taskType === TaskType.Publication && !airAt) {
      setNotice('Lịch lên bài cần có ngày và giờ air.');
      return;
    }
    setSaving(true);
    try {
      const dueDate = toDueDate(draft.dueDate);
      const activeMemberIds = new Set(
        taskMembers.filter((person) => person.active).map((person) => person.userId),
      );
      const collaboratorIds = draft.collaboratorIds.filter(
        (id) => id !== draft.ownerId && activeMemberIds.has(id),
      );
      if (panelMode === 'edit' && activeTask) {
        await updateTask(activeTask._id, {
          title: draft.title.trim(),
          description: draft.description.trim(),
          ...(draft.ownerId !== activeTask.ownerId ? { ownerId: draft.ownerId } : {}),
          collaboratorIds,
          dueDate: dueDate ?? null,
          taskType: draft.taskType,
          ...(draft.taskType === TaskType.Publication && airAt ? { airAt } : {}),
        });
        setNotice('Đã cập nhật task');
      } else {
        const created = await createTask({
          title: draft.title.trim(),
          description: draft.description.trim() || undefined,
          projectId: project._id,
          ownerId: draft.ownerId,
          collaboratorIds,
          taskType: draft.taskType,
          ...(dueDate ? { dueDate } : {}),
          ...(draft.taskType === TaskType.Publication && airAt ? { airAt } : {}),
          ...(draft.previousTaskId ? { previousTaskId: draft.previousTaskId } : {}),
        });
        const canViewCreatedTask =
          canSeeAllProjectTasks || created.ownerId === currentUser?.id;
        setNotice(
          canViewCreatedTask
            ? 'Đã tạo task'
            : `Đã tạo task và giao cho ${memberName(created.ownerId)}.`,
        );
        if (created.cycleId) setSelectedCycleId(created.cycleId);
        setTasks((current) => [
          created,
          ...current.filter((task) => task._id !== created._id),
        ]);
        if (!canViewCreatedTask) {
          setPanelMode(null);
          setActiveTaskId(null);
          await load(false);
          return;
        }
        setActiveTaskId(created._id);
        setPanelMode('detail');
        await load(false);
        setTasks((current) => current.some((task) => task._id === created._id)
          ? current
          : [created, ...current]);
        return;
      }
      await load(false);
      setPanelMode('detail');
    } catch (error) {
      setNotice(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function runTaskAction(
    taskId: string,
    action: () => Promise<ApiTask>,
    successMessage: string,
    closeAfter = false,
  ) {
    setBusyTaskId(taskId);
    try {
      const updatedTask = await action();
      if (!closeAfter) {
        setTasks((current) => current.map((task) =>
          task._id === updatedTask._id ? updatedTask : task,
        ));
      }
      setNotice(successMessage);
      await load(false);
      if (closeAfter) {
        setPanelMode(null);
        setActiveTaskId(null);
      } else {
        setTasks((current) => current.some((task) => task._id === updatedTask._id)
          ? current
          : [updatedTask, ...current]);
      }
    } catch (error) {
      setNotice(getErrorMessage(error));
      await load(false);
    } finally {
      setBusyTaskId('');
    }
  }

  async function handleMove(
    task: ApiTask,
    statusType: TaskStatusType,
    position: { afterTaskId?: string; beforeTaskId?: string } = {},
  ) {
    if (!canMoveTask(task)) {
      setNotice('Bạn chỉ có thể di chuyển task được giao cho mình.');
      return;
    }
    if (!canMoveToStatus(statusType)) {
      setNotice('Bạn chưa thể chuyển task tới cột này.');
      return;
    }
    if (
      task.statusType === statusType &&
      !position.afterTaskId &&
      !position.beforeTaskId
    ) return;

    const previousTasks = tasks;
    setTasks((current) => current.map((item) =>
      item._id === task._id ? { ...item, statusType } : item,
    ));
    setBusyTaskId(task._id);
    try {
      const updatedTask = await moveTask(task._id, statusType, position);
      setTasks((current) => current.map((item) =>
        item._id === updatedTask._id ? updatedTask : item,
      ));
      setNotice('Đã cập nhật trạng thái task');
    } catch (error) {
      setTasks(previousTasks);
      setNotice(getErrorMessage(error));
    } finally {
      setBusyTaskId('');
      setDraggedTaskId('');
      setDragOverStatus(null);
    }
  }

  function handleDropOnColumn(event: DragEvent<HTMLElement>, status: TaskStatusType) {
    event.preventDefault();
    const taskId = event.dataTransfer.getData('text/plain') || draggedTaskId;
    const task = tasks.find((item) => item._id === taskId);
    if (task) void handleMove(task, status);
    setDragOverStatus(null);
  }

  function handleDropOnTask(event: DragEvent<HTMLElement>, target: ApiTask) {
    event.preventDefault();
    event.stopPropagation();
    const taskId = event.dataTransfer.getData('text/plain') || draggedTaskId;
    const task = tasks.find((item) => item._id === taskId);
    if (!task || task._id === target._id) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const isBefore = event.clientY < bounds.top + bounds.height / 2;
    void handleMove(
      task,
      target.statusType,
      isBefore
        ? { beforeTaskId: target._id }
        : { afterTaskId: target._id },
    );
  }

  async function archiveSelectedTask() {
    if (!activeTask || !canManageTasks || !canMutateTasks) return;
    if (!window.confirm(`Lưu trữ task “${activeTask.title}”?`)) return;
    await runTaskAction(
      activeTask._id,
      () => archiveTask(activeTask._id),
      'Đã lưu trữ task',
      true,
    );
  }

  if (loading) {
    return (
      <main className="mytasks-main project-detail-main">
        <div className="project-detail-skeleton" aria-busy="true">
          <span /><span /><span /><span />
        </div>
      </main>
    );
  }

  if (pageError || !project) {
    return (
      <main className="mytasks-main project-detail-main">
        <div className="project-detail-error" role="alert">
          <h1>Không thể mở dự án</h1>
          <p>{pageError || 'Dự án không còn khả dụng.'}</p>
          <button type="button" className="projects-secondary-button" onClick={() => void load()}>
            Thử lại
          </button>
          <Link href="/projects">Quay lại danh sách dự án</Link>
        </div>
      </main>
    );
  }

  return (
    <>
      <main className="mytasks-main project-detail-main">
        <header className="mytasks-topbar">
          <div className="breadcrumb">
            <Link href="/projects">Dự án</Link>
            <strong>{project.name}</strong>
          </div>
        </header>
        <div className="mytasks-content project-detail-content">
          <Link className="project-back-link" href="/projects">← Danh sách dự án</Link>
          <header className="project-detail-heading">
            <div className="project-detail-title">
              <span className="project-detail-mark">{getInitial(project.name)}</span>
              <div>
                <p className="page-eyebrow">{project.serviceType || 'DỰ ÁN AGENCY'}</p>
                <h1>{project.name}</h1>
                <p className="page-description">
                  {projectLeaderCount} Leader
                  <span aria-hidden="true"> · </span>
                  {team.length - projectLeaderCount} thành viên
                </p>
              </div>
            </div>
            {canManageTasks && canMutateTasks ? (
              <button className="projects-create-button" type="button" onClick={openCreateTask}>
                <span aria-hidden="true">＋</span>
                Tạo task
              </button>
            ) : null}
          </header>

          <section className="project-cycle-panel" aria-label="Chu kỳ dự án">
            <div className="project-cycle-header">
              <div>
                <p className="page-eyebrow">CHU KỲ DỊCH VỤ</p>
                {cycles.length ? (
                  <label className="project-cycle-select">
                    <span>Lọc task theo đợt</span>
                    <select
                      value={selectedCycleId}
                      onChange={(event) => {
                        setPanelMode(null);
                        setActiveTaskId(null);
                        setSelectedCycleId(event.target.value);
                      }}
                    >
                      {cycles.map((cycle) => (
                        <option value={cycle._id} key={cycle._id}>
                          Đợt {cycle.sequence} · {cycle.name}
                          {cycle.status === ProjectCycleStatus.Active ? ' · Đang thực hiện' : ' · Đã nghiệm thu'}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <h2>Chưa có đợt dự án</h2>
                )}
              </div>
              {selectedCycle ? (
                <div className="project-cycle-dates">
                  <span>Bắt đầu {formatDueDate(selectedCycle.startDate)}</span>
                  <span>Hạn nghiệm thu {formatDueDate(selectedCycle.acceptanceDueDate)}</span>
                  {selectedCycle.status === ProjectCycleStatus.Accepted && selectedCycle.acceptedAt ? (
                    <span>Đã nghiệm thu {formatDueDate(selectedCycle.acceptedAt)}</span>
                  ) : null}
                </div>
              ) : null}
              {hasActiveCycle && !activeCycle && canManageTasks ? (
                <button
                  type="button"
                  className="projects-secondary-button"
                  onClick={() => {
                    const current = cycles.find(
                      (cycle) => cycle.status === ProjectCycleStatus.Active,
                    );
                    if (current) setSelectedCycleId(current._id);
                  }}
                >
                  Mở đợt đang thực hiện để quản lý task
                </button>
              ) : null}
            </div>

            {isAdmin && selectedCycle?.status === ProjectCycleStatus.Accepted ? (
              <div className="project-cycle-report-access">
                <Link
                  className="projects-secondary-button"
                  href={`/projects/${projectId}/reports`}
                >
                  Xem báo cáo nghiệm thu
                </Link>
              </div>
            ) : null}

            {selectedCycle?.delayRequests.length ? (
              <div className="project-cycle-delay-list">
                {selectedCycle.delayRequests.map((request) => (
                  <article className="project-cycle-delay-item" key={request._id}>
                    <div className="project-cycle-delay-copy">
                      <strong>
                        {request.status === CycleDelayStatus.Pending
                          ? 'Chờ Admin duyệt'
                          : request.status === CycleDelayStatus.Approved
                            ? 'Đã duyệt · Chờ Leader chọn ngày'
                            : request.status === CycleDelayStatus.Rejected
                              ? 'Đã từ chối'
                              : 'Đã áp dụng hạn mới'}
                      </strong>
                      <span>{formatDueDate(request.requestedAt)} · Hạn cũ {formatDueDate(request.previousAcceptanceDueDate)}</span>
                      <p>{request.reason}</p>
                      {request.reviewNote ? <p>Ý kiến Admin: {request.reviewNote}</p> : null}
                      {request.newAcceptanceDueDate ? (
                        <span>Hạn mới: {formatDueDate(request.newAcceptanceDueDate)}</span>
                      ) : null}
                    </div>
                    {isAdmin && request.status === CycleDelayStatus.Pending ? (
                      <div className="project-cycle-review">
                        <label>
                          Ghi chú (bắt buộc nếu từ chối)
                          <textarea
                            rows={2}
                            value={delayNotes[request._id] ?? ''}
                            onChange={(event) => setDelayNotes({
                              ...delayNotes,
                              [request._id]: event.target.value,
                            })}
                          />
                        </label>
                        <div>
                          <button
                            type="button"
                            className="projects-secondary-button"
                            disabled={cycleSaving}
                            onClick={() => void handleDelayReview(request._id, false)}
                          >
                            Từ chối
                          </button>
                          <button
                            type="button"
                            className="projects-create-button"
                            disabled={cycleSaving}
                            onClick={() => void handleDelayReview(request._id, true)}
                          >
                            Duyệt
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {isProjectLeader &&
                    request.status === CycleDelayStatus.Approved &&
                    activeCycle ? (
                      <div className="project-cycle-set-date">
                        <label>
                          Hạn nghiệm thu mới
                          <input
                            type="date"
                            min={tomorrowInput()}
                            value={delayDateDrafts[request._id] ?? ''}
                            onChange={(event) => setDelayDateDrafts({
                              ...delayDateDrafts,
                              [request._id]: event.target.value,
                            })}
                          />
                        </label>
                        <button
                          type="button"
                          className="projects-create-button"
                          disabled={cycleSaving || !delayDateDrafts[request._id]}
                          onClick={() => void saveDelayedDate(request._id)}
                        >
                          Lưu hạn mới
                        </button>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : null}

            {activeCycle && isProjectLeader && delayDue && incompleteCount > 0 &&
            lastDelayRequest?.status !== CycleDelayStatus.Pending &&
            lastDelayRequest?.status !== CycleDelayStatus.Approved ? (
              <div className="project-cycle-delay-form">
                <label>
                  Task chưa hoàn thành ({incompleteCount}). Nêu lý do trễ để gửi Admin
                  <textarea
                    rows={3}
                    value={delayReason}
                    onChange={(event) => setDelayReason(event.target.value)}
                    placeholder="Nêu nguyên nhân, phần việc bị ảnh hưởng và kế hoạch xử lý..."
                  />
                </label>
                <button
                  type="button"
                  className="projects-create-button"
                  disabled={cycleSaving || !delayReason.trim()}
                  onClick={() => void submitDelayRequest()}
                >
                  Gửi yêu cầu delay
                </button>
              </div>
            ) : null}

            {activeCycle && canManageTasks ? (
              <div className="project-cycle-accept">
                <label>
                  Ghi chú nghiệm thu
                  <input
                    value={cycleNote}
                    maxLength={2000}
                    onChange={(event) => setCycleNote(event.target.value)}
                    placeholder="Ghi chú tổng kết (không bắt buộc)"
                  />
                </label>
                <button
                  type="button"
                  className="projects-create-button"
                  disabled={cycleSaving || incompleteCount > 0 ||
                    lastDelayRequest?.status === CycleDelayStatus.Pending ||
                    lastDelayRequest?.status === CycleDelayStatus.Approved}
                  onClick={() => void acceptSelectedCycle()}
                >
                  {incompleteCount
                    ? `Còn ${incompleteCount} task chưa xong`
                    : 'Nghiệm thu đợt'}
                </button>
              </div>
            ) : null}

            {!hasActiveCycle && canManageTasks ? (
              <form className="project-cycle-create-form" onSubmit={submitCycle}>
                <label>
                  Tên đợt
                  <input
                    required
                    maxLength={120}
                    value={cycleName}
                    onChange={(event) => setCycleName(event.target.value)}
                    placeholder="Ví dụ: Tháng 12/2026"
                  />
                </label>
                <label>
                  Ngày bắt đầu
                  <input
                    required
                    type="date"
                    value={cycleStartDate}
                    onChange={(event) => setCycleStartDate(event.target.value)}
                  />
                </label>
                <label>
                  Hạn nghiệm thu dự kiến
                  <input
                    required
                    type="date"
                    min={cycleStartDate}
                    value={cycleDueDate}
                    onChange={(event) => setCycleDueDate(event.target.value)}
                  />
                </label>
                <button
                  className="projects-create-button"
                  type="submit"
                  disabled={cycleSaving || !cycleName.trim()}
                >
                  {cycleSaving ? 'Đang tạo...' : 'Tạo đợt'}
                </button>
              </form>
            ) : null}
          </section>

          <section className="project-detail-overview" aria-label="Tiến độ dự án">
            <article>
              <small>{canSeeAllProjectTasks ? 'Tổng task' : 'Task của tôi'}</small>
              <strong>{visibleTasks.length}</strong>
              <span>{canSeeAllProjectTasks ? 'Trong dự án' : 'Được giao cho bạn'}</span>
            </article>
            <article>
              <small>Đang xử lý</small>
              <strong>{visibleTasks.length - completedCount}</strong>
              <span>{pendingCount} task chờ tiếp nhận</span>
            </article>
            <article className={overdueCount ? 'is-overdue' : ''}>
              <small>Quá hạn</small>
              <strong>{overdueCount}</strong>
              <span>Cần theo dõi</span>
            </article>
            <article className="project-progress-card">
              <div className="project-progress-label">
                <small>Hoàn thành</small>
                <strong>{progress}%</strong>
              </div>
              <div className="project-progress-track" aria-label={`Hoàn thành ${progress}%`}>
                <span style={{ width: `${progress}%` }} />
              </div>
              <span>{completedCount} / {visibleTasks.length} task</span>
            </article>
          </section>

          <div className="project-view-tabs" role="group" aria-label="Chế độ xem task">
            <button
              type="button"
              aria-pressed={viewMode === 'board'}
              className={viewMode === 'board' ? 'is-active' : ''}
              onClick={() => setViewMode('board')}
            >
              Bảng Kanban
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'calendar'}
              className={viewMode === 'calendar' ? 'is-active' : ''}
              onClick={() => setViewMode('calendar')}
            >
              Lịch dự án
            </button>
          </div>

          <section className="project-board-toolbar" aria-label="Bộ lọc task">
            <label className="project-task-search">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <circle cx="10.8" cy="10.8" r="6.8" />
                <path d="m16 16 4.5 4.5" />
              </svg>
              <span className="sr-only">Tìm task</span>
              <input
                type="search"
                placeholder="Tìm task trong dự án"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            {canSeeAllProjectTasks ? (
              <label className="project-owner-filter">
                <span>Người phụ trách</span>
                <select value={ownerFilter} onChange={(event) => setOwnerFilter(event.target.value)}>
                  <option value="all">Tất cả</option>
                  {taskMembers.map((person) => (
                    <option value={person.userId} key={person.userId}>{person.name}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {viewMode === 'calendar' ? (
              <label className="project-owner-filter">
                <span>Loại lịch</span>
                <select
                  value={calendarFilter}
                  onChange={(event) => setCalendarFilter(event.target.value as 'all' | 'due' | 'air')}
                >
                  <option value="all">Hạn + lịch air</option>
                  <option value="due">Hạn công việc</option>
                  <option value="air">Lịch air</option>
                </select>
              </label>
            ) : null}
          </section>

          {viewMode === 'calendar' ? (
            <section className="project-calendar" aria-label="Lịch dự án">
              <header className="project-calendar-header">
                <div>
                  <span className="project-calendar-eyebrow">LỊCH THEO ĐỢT</span>
                  <h2>{selectedCycle?.name ?? 'Lịch dự án'}</h2>
                  <p>
                    {selectedCycle
                      ? `${formatCycleDate(cycleStartKey)} – ${formatCycleDate(cycleEndKey)}`
                      : 'Tạo hoặc chọn một đợt để xem lịch.'}
                  </p>
                </div>
                <div className="project-calendar-controls">
                  <div className="project-calendar-month-nav" aria-label="Điều hướng tháng">
                    <button
                      type="button"
                      className="projects-secondary-button"
                      aria-label="Tháng trước"
                      disabled={!canNavigatePrevious}
                      onClick={() => {
                        const month = calendarMonths[selectedCalendarMonthIndex - 1];
                        if (!month) return;
                        const [year, value] = month.key.split('-').map(Number);
                        setCalendarMonth(new Date(year, value - 1, 1));
                      }}
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      className="projects-secondary-button"
                      aria-label="Tháng sau"
                      disabled={!canNavigateNext}
                      onClick={() => {
                        const month = calendarMonths[selectedCalendarMonthIndex + 1];
                        if (!month) return;
                        const [year, value] = month.key.split('-').map(Number);
                        setCalendarMonth(new Date(year, value - 1, 1));
                      }}
                    >
                      ›
                    </button>
                  </div>
                  <button
                    type="button"
                    className="projects-secondary-button"
                    disabled={!todayIsInCycle}
                    onClick={() => {
                      const [year, month] = todayKey.split('-').map(Number);
                      setCalendarMonth(new Date(year, month - 1, 1));
                    }}
                  >
                    Hôm nay
                  </button>
                </div>
              </header>
              {taskError ? (
                <div className="project-calendar-empty" role="alert">
                  Không tải được task: {taskError}
                  <button
                    type="button"
                    className="projects-secondary-button"
                    onClick={() => void load()}
                  >
                    Tải lại task
                  </button>
                </div>
              ) : null}
              {!selectedCycle ? (
                <div className="project-calendar-empty">
                  Tạo hoặc chọn một đợt để xem lịch trong thời gian của đợt.
                </div>
              ) : null}
              {selectedCycle && !taskError && !hasCalendarEvents ? (
                <div className="project-calendar-empty">
                  Đợt này chưa có hạn công việc hoặc lịch air.
                </div>
              ) : null}
              {selectedCycle && !taskError && hasCalendarEvents && !hasFilteredCalendarEvents ? (
                <div className="project-calendar-empty">
                  Không có lịch phù hợp với bộ lọc.
                </div>
              ) : null}
              {selectedCalendarMonth ? (
                <section className="project-calendar-month" key={selectedCalendarMonth.key}>
                  <header className="project-calendar-month-header">
                    <h3>{selectedCalendarMonth.label}</h3>
                    <span>{selectedCalendarMonth.days.filter((day) => day.inCycle).length} ngày trong đợt</span>
                  </header>
                  <div className="project-calendar-scroll">
                    <div className="project-calendar-grid">
                      {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((day) => (
                        <div className="project-calendar-weekday" key={day}>{day}</div>
                      ))}
                      {selectedCalendarMonth.days.map(({ date, key, inMonth, inCycle, events }) => (
                        <div
                          className={`project-calendar-day ${inMonth ? '' : 'is-outside'} ${inCycle ? '' : 'is-outside-cycle'} ${key === todayKey && inCycle ? 'is-today' : ''}`}
                          id={inMonth ? `project-calendar-day-${key}` : undefined}
                          key={key}
                        >
                          {inCycle ? (
                            <>
                              <time dateTime={key}>{date.getDate()}</time>
                              <div className="project-calendar-events">
                                {events.map(({ task, kind, at }) => (
                                  <button
                                    className={`project-calendar-event is-${kind} status-${task.statusType}`}
                                    type="button"
                                    key={`${task._id}-${kind}`}
                                    onClick={() => openTask(task)}
                                    title={`${kind === 'air' ? 'Lịch air' : 'Hạn công việc'} · ${statusLabels[task.statusType]} · ${task.title} · Phụ trách: ${memberName(task.ownerId)}`}
                                  >
                                    <span className="project-calendar-event-meta">
                                      {kind === 'air' ? (
                                        <span className="project-calendar-event-kind is-air">
                                          Air
                                        </span>
                                      ) : null}
                                      <span className={`project-calendar-event-status status-${task.statusType}`}>
                                        {statusLabels[task.statusType]}
                                      </span>
                                      {kind === 'air' ? (
                                        <time>{new Intl.DateTimeFormat('vi-VN', {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        }).format(new Date(at))}</time>
                                      ) : null}
                                    </span>
                                    <strong>{task.title}</strong>
                                    <span className="project-calendar-event-owner">
                                      Phụ trách: {memberName(task.ownerId)}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              ) : null}
              <p className="project-calendar-legend">
                <span className="is-due">● Hạn công việc</span>
                <span className="is-air">● Lịch air</span>
              </p>
              <div className="project-calendar-status-legend" aria-label="Chú thích trạng thái task">
                {taskStatuses.map((status) => (
                  <span className={`status-${status}`} key={status}>
                    <i aria-hidden="true" />
                    {statusLabels[status]}
                  </span>
                ))}
              </div>
            </section>
          ) : visibleTasks.length === 0 ? (
            <section className="project-board-empty">
              <span aria-hidden="true">▦</span>
              {taskError ? (
                <>
                  <h2>Không tải được task</h2>
                  <p role="alert">{taskError}</p>
                  <button
                    className="projects-secondary-button"
                    type="button"
                    onClick={() => void load()}
                  >
                    Tải lại task
                  </button>
                </>
              ) : (
                <>
                  <h2>
                    {!canSeeAllProjectTasks
                      ? 'Chưa có task được giao cho bạn'
                      : selectedCycle
                      ? `Chưa có task trong đợt ${selectedCycle.name}`
                      : 'Dự án chưa có đợt'}
                  </h2>
                  <p>
                    {!canSeeAllProjectTasks
                      ? 'Task sẽ hiển thị tại đây sau khi được giao cho bạn.'
                      : selectedCycle
                      ? 'Tạo task đầu tiên để bắt đầu phân công và theo dõi tiến độ.'
                      : 'Tạo đợt dự án trước khi thêm task.'}
                  </p>
                </>
              )}
              {canManageTasks && canMutateTasks ? (
                <button className="projects-create-button" type="button" onClick={openCreateTask}>
                  <span aria-hidden="true">＋</span>
                  {canSeeAllProjectTasks ? 'Tạo task đầu tiên' : 'Tạo task'}
                </button>
              ) : null}
            </section>
          ) : filteredTasks.length === 0 ? (
            <section className="project-board-empty compact">
              <h2>Không tìm thấy task phù hợp</h2>
              <p>Thử từ khóa hoặc người phụ trách khác.</p>
              <button
                className="projects-secondary-button"
                type="button"
                onClick={() => { setSearch(''); setOwnerFilter('all'); }}
              >
                Xóa bộ lọc
              </button>
            </section>
          ) : (
            <div className="project-board" aria-label="Bảng task theo trạng thái">
              {taskStatuses.map((status) => {
                const columnTasks = filteredTasks
                  .filter((task) => task.statusType === status)
                  .sort((a, b) => a.position.localeCompare(b.position));
                return (
                  <section
                    className={`project-board-column status-column-${status} ${dragOverStatus === status ? 'is-drag-over' : ''}`}
                    key={status}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragOverStatus(status);
                    }}
                    onDragLeave={() => setDragOverStatus(null)}
                    onDrop={(event) => handleDropOnColumn(event, status)}
                  >
                    <header className="project-board-column-heading">
                      <span className="project-status-dot" />
                      <h2>{statusLabels[status]}</h2>
                      <span className="project-board-count">{columnTasks.length}</span>
                    </header>
                    <div className="project-board-cards">
                      {columnTasks.map((task) => {
                        const ownerName = memberName(task.ownerId);
                        const canMove = canMoveTask(task);
                        return (
                          <article
                            className={`project-task-card ${isOverdue(task) ? 'is-overdue' : ''} ${draggedTaskId === task._id ? 'is-dragging' : ''}`}
                            key={task._id}
                            draggable={canMove}
                            onDragStart={(event) => {
                              if (!canMove) return;
                              setDraggedTaskId(task._id);
                              event.dataTransfer.setData('text/plain', task._id);
                              event.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              setDraggedTaskId('');
                              setDragOverStatus(null);
                            }}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => handleDropOnTask(event, task)}
                          >
                            <div className="project-task-card-top">
                              <span className={`project-task-type-badge ${task.taskType === TaskType.Publication ? 'is-publication' : ''}`}>
                                {task.taskType === TaskType.Publication ? 'Lịch lên bài' : 'Công việc'}
                              </span>
                              <span className={`project-task-acceptance acceptance-${task.acceptance.status}`}>
                                {task.acceptance.status === AcceptanceStatus.Pending
                                  ? 'Chờ tiếp nhận'
                                  : task.acceptance.status === AcceptanceStatus.Declined
                                    ? 'Báo bận'
                                    : 'Đã tiếp nhận'}
                              </span>
                              {task.revisionCount > 0 ? (
                                <span className="project-task-revisions">Sửa {task.revisionCount} lần</span>
                              ) : null}
                            </div>
                            <button
                              className="project-task-title"
                              type="button"
                              onClick={() => openTask(task)}
                            >
                              {task.title}
                            </button>
                            <div className="project-task-owner">
                              <span className="project-task-avatar">{getInitial(ownerName)}</span>
                              <span>{ownerName}</span>
                            </div>
                            <div className="project-task-card-footer">
                              <div className="project-task-dates">
                                {task.dueDate ? (
                                  <span className={isOverdue(task) ? 'project-task-due is-overdue' : 'project-task-due'}>
                                    Hạn {formatDueDate(task.dueDate)}
                                  </span>
                                ) : null}
                                {task.taskType === TaskType.Publication && task.airAt ? (
                                  <span className="project-task-air">
                                    Air {formatDateTime(task.airAt)}
                                  </span>
                                ) : null}
                                {!task.dueDate && !(task.taskType === TaskType.Publication && task.airAt) ? (
                                  <span className="project-task-due">Chưa đặt lịch</span>
                                ) : null}
                              </div>
                              {canMove ? (
                                <label className="project-task-move">
                                  <span className="sr-only">Chuyển trạng thái task {task.title}</span>
                                  <select
                                    value={task.statusType}
                                    disabled={busyTaskId === task._id}
                                    onClick={(event) => event.stopPropagation()}
                                    onChange={(event) => {
                                      const status = taskStatuses.find((item) => item === event.target.value);
                                      if (status) void handleMove(task, status);
                                    }}
                                  >
                                    {taskStatuses.map((targetStatus) => (
                                      <option
                                        value={targetStatus}
                                        key={targetStatus}
                                        disabled={!canMoveToStatus(targetStatus)}
                                      >
                                        {statusLabels[targetStatus]}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              ) : null}
                            </div>
                            {canMutateTasks &&
                            task.acceptance.status === AcceptanceStatus.Pending &&
                            task.statusType !== TaskStatusType.Done &&
                            (isAdmin || task.ownerId === currentUser?.id) ? (
                              <button
                                type="button"
                                className="project-task-card-accept"
                                disabled={busyTaskId === task._id}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  void runTaskAction(
                                    task._id,
                                    () => acceptTask(task._id),
                                    'Đã tiếp nhận task',
                                  );
                                }}
                              >
                                {busyTaskId === task._id ? 'Đang tiếp nhận…' : 'Tiếp nhận'}
                              </button>
                            ) : null}
                          </article>
                        );
                      })}
                      {columnTasks.length === 0 ? (
                        <div className="project-board-column-empty">Chưa có task</div>
                      ) : null}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {notice ? <div className="task-toast" role="status">{notice}</div> : null}

      {panelMode ? (
        <div className="project-task-panel-backdrop" onMouseDown={(event) => {
          if (event.currentTarget === event.target) closePanel();
        }}>
          <aside className="project-task-panel" role="dialog" aria-modal="true" aria-labelledby="project-task-panel-title">
            <header className="project-task-panel-header">
              <div>
                <p className="page-eyebrow">{project.name}</p>
                <h2 id="project-task-panel-title">
                  {panelMode === 'create' ? 'Tạo task mới' : panelMode === 'edit' ? 'Chỉnh sửa task' : 'Chi tiết task'}
                </h2>
              </div>
              <button type="button" className="modal-close" aria-label="Đóng" onClick={closePanel}>×</button>
            </header>

            {panelMode === 'create' || panelMode === 'edit' ? (
              <form className="project-task-form" onSubmit={submitTaskForm}>
                {panelMode === 'create' && draft.previousTaskId ? (
                  <p className="project-task-link-note">
                    Task tiếp theo của: <strong>{linkedTaskTitle(draft.previousTaskId)}</strong>
                    <button
                      type="button"
                      className="projects-secondary-button"
                      onClick={() => setDraft({ ...draft, previousTaskId: '' })}
                    >
                      Bỏ liên kết
                    </button>
                  </p>
                ) : null}
                <label>
                  Tên task *
                  <input
                    autoFocus
                    required
                    maxLength={200}
                    value={draft.title}
                    onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                    placeholder="Ví dụ: Lên nội dung bài đăng tuần 1"
                  />
                </label>
                <label>
                  Mô tả
                  <textarea
                    rows={5}
                    maxLength={20000}
                    value={draft.description}
                    onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                    placeholder="Mục tiêu, yêu cầu và lưu ý cho task..."
                  />
                </label>
                <label>
                  Người phụ trách *
                  <select
                    required
                    value={draft.ownerId}
                    onChange={(event) => setDraft({ ...draft, ownerId: event.target.value })}
                  >
                    <option value="" disabled>
                      {taskMembers.some((person) => person.active)
                        ? 'Chọn người phụ trách'
                        : 'Chưa có thành viên đang hoạt động'}
                    </option>
                    {taskMembers.map((person) => (
                      <option
                        key={person.userId}
                        value={person.userId}
                        disabled={!person.active && person.userId !== draft.ownerId}
                      >
                        {person.name}{!person.active ? ' · Đã ngưng hoạt động' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Loại task
                  <select
                    value={draft.taskType}
                    onChange={(event) => setDraft({
                      ...draft,
                      taskType: event.target.value as TaskType,
                      airAt: event.target.value === TaskType.Publication ? draft.airAt : '',
                    })}
                  >
                    <option value={TaskType.Normal}>Công việc</option>
                    <option value={TaskType.Publication}>Lịch lên bài</option>
                  </select>
                </label>
                {draft.taskType === TaskType.Publication ? (
                  <label>
                    Ngày và giờ air *
                    <input
                      type="datetime-local"
                      required
                      min={activeCycle ? `${toDateInput(activeCycle.startDate)}T00:00` : undefined}
                      max={activeCycle ? `${toDateInput(activeCycle.acceptanceDueDate)}T23:59` : undefined}
                      value={draft.airAt}
                      onChange={(event) => setDraft({ ...draft, airAt: event.target.value })}
                    />
                  </label>
                ) : null}
                <p className="project-task-cycle-date-hint">
                  Ngày hoàn thành và ngày air phải nằm trong thời gian của đợt đang mở.
                </p>
                <label>
                  Hạn hoàn thành
                  <input
                    type="date"
                    min={activeCycle ? toDateInput(activeCycle.startDate) : undefined}
                    max={activeCycle ? toDateInput(activeCycle.acceptanceDueDate) : undefined}
                    value={draft.dueDate}
                    onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
                  />
                </label>
                <fieldset className="project-collaborator-field">
                  <legend>Cộng tác viên</legend>
                  {taskMembers.filter((person) => person.active && person.userId !== draft.ownerId).length ? (
                    taskMembers
                      .filter((person) => person.active && person.userId !== draft.ownerId)
                      .map((person) => (
                        <label key={person.userId}>
                          <input
                            type="checkbox"
                            checked={draft.collaboratorIds.includes(person.userId)}
                            onChange={() => setDraft({
                              ...draft,
                              collaboratorIds: draft.collaboratorIds.includes(person.userId)
                                ? draft.collaboratorIds.filter((id) => id !== person.userId)
                                : [...draft.collaboratorIds, person.userId],
                            })}
                          />
                          <span>{person.name}</span>
                        </label>
                      ))
                  ) : <p>Chưa có thành viên khác để thêm.</p>}
                </fieldset>
                <div className="project-task-panel-actions">
                  <button type="button" className="projects-secondary-button" onClick={() => {
                    if (panelMode === 'edit') setPanelMode('detail');
                    else closePanel();
                  }} disabled={saving}>
                    Hủy
                  </button>
                  <button className="projects-create-button" type="submit" disabled={saving || !draft.title.trim() || !draft.ownerId}>
                    {saving ? 'Đang lưu...' : panelMode === 'create' ? 'Tạo task' : 'Lưu thay đổi'}
                  </button>
                </div>
              </form>
            ) : activeTask ? (
              <div className="project-task-detail">
                <div className="project-task-detail-status">
                  <span className={`project-task-status-badge status-${activeTask.statusType}`}>
                    {statusLabels[activeTask.statusType]}
                  </span>
                  {isOverdue(activeTask) ? <span className="project-overdue-badge">Quá hạn</span> : null}
                </div>
                <h3>{activeTask.title}</h3>
                <p className="project-task-type-label">
                  {activeTask.taskType === TaskType.Publication ? 'Lịch lên bài' : 'Công việc'}
                </p>
                <p className="project-task-detail-description">
                  {activeTask.description || 'Chưa có mô tả cho task này.'}
                </p>
                {activeTask.previousTaskId || nextTasks.length || (canMutateTasks && canManageTasks) ? (
                  <section className="project-task-chain">
                    {activeTask.previousTaskId ? (
                      <p>
                        Dựa trên:{' '}
                        {tasks.some((task) => task._id === activeTask.previousTaskId) ? (
                          <button type="button" className="project-task-link" onClick={() => setActiveTaskId(activeTask.previousTaskId ?? null)}>
                            {linkedTaskTitle(activeTask.previousTaskId)}
                          </button>
                        ) : (
                          <strong>{linkedTaskTitle(activeTask.previousTaskId)}</strong>
                        )}
                      </p>
                    ) : null}
                    {nextTasks.length ? (
                      <div>
                        Task tiếp theo:
                        <ul>
                          {nextTasks.map((task) => (
                            <li key={task._id}>
                              <button type="button" className="project-task-link" onClick={() => setActiveTaskId(task._id)}>
                                {task.title}
                              </button>
                              {' · '}{memberName(task.ownerId)} · {statusLabels[task.statusType]}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {canMutateTasks && canManageTasks ? (
                      <button type="button" className="projects-secondary-button" onClick={() => openNextTask(activeTask)}>
                        Tạo task tiếp theo
                      </button>
                    ) : null}
                  </section>
                ) : null}
                <dl className="project-task-detail-meta">
                  <div><dt>Người phụ trách</dt><dd>{memberName(activeTask.ownerId)}</dd></div>
                  <div><dt>Hạn hoàn thành</dt><dd>{formatDueDate(activeTask.dueDate)}</dd></div>
                  {activeTask.taskType === TaskType.Publication ? (
                    <div><dt>Ngày air</dt><dd>{formatDateTime(activeTask.airAt)}</dd></div>
                  ) : null}
                  {selectedCycle ? <div><dt>Đợt</dt><dd>{selectedCycle.name}</dd></div> : null}
                  <div>
                    <dt>Tiếp nhận</dt>
                    <dd>{activeTask.acceptance.status === AcceptanceStatus.Pending
                      ? 'Đang chờ'
                      : activeTask.acceptance.status === AcceptanceStatus.Accepted
                        ? 'Đã tiếp nhận'
                        : 'Đã báo bận'}
                    </dd>
                  </div>
                  {activeTask.acceptance.reason ? (
                    <div><dt>Lý do báo bận</dt><dd>{activeTask.acceptance.reason}</dd></div>
                  ) : null}
                  {activeTask.submissionNote ? (
                    <div><dt>Ghi chú nộp duyệt</dt><dd>{activeTask.submissionNote}</dd></div>
                  ) : null}
                  <div><dt>Số lần chỉnh sửa</dt><dd>{activeTask.revisionCount}</dd></div>
                </dl>
                {activeTask.collaboratorIds?.length ? (
                  <section className="project-task-collaborators">
                    <h4>Cộng tác viên</h4>
                  <div>{activeTask.collaboratorIds.map((id) => (
                      <span key={id}>{memberName(id)}</span>
                    ))}</div>
                  </section>
                ) : null}

                {canMutateTasks && (canManageTasks || activeTask.ownerId === currentUser?.id) ? (
                  <label className="project-task-detail-move">
                    Chuyển trạng thái
                    <select
                      value={activeTask.statusType}
                      disabled={busyTaskId === activeTask._id}
                      onChange={(event) => {
                        const status = taskStatuses.find((item) => item === event.target.value);
                        if (status) void handleMove(activeTask, status);
                      }}
                    >
                      {taskStatuses.map((status) => (
                        <option value={status} key={status} disabled={!canMoveToStatus(status)}>
                          {statusLabels[status]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                {canMutateTasks && (activeTask.ownerId === currentUser?.id || isAdmin) ? (
                  activeTask.acceptance.status === AcceptanceStatus.Pending &&
                  activeTask.statusType !== TaskStatusType.Done ? (
                    <section className="project-task-workflow">
                      <h4>Phân công</h4>
                      {activeTask.ownerId === currentUser?.id ? (
                        <div className="project-task-panel-actions">
                          <button
                            type="button"
                            className="projects-create-button"
                            disabled={busyTaskId === activeTask._id}
                            onClick={() => void runTaskAction(activeTask._id, () => acceptTask(activeTask._id), 'Đã tiếp nhận task')}
                          >
                            Tiếp nhận
                          </button>
                        </div>
                      ) : null}
                      {activeTask.ownerId === currentUser?.id ? (
                        <label>
                          Lý do báo bận
                          <textarea
                            rows={2}
                            value={declineReason}
                            onChange={(event) => setDeclineReason(event.target.value)}
                            placeholder="Nêu lý do để Leader giao lại task..."
                          />
                          <button
                            type="button"
                            className="projects-secondary-button"
                            disabled={busyTaskId === activeTask._id || !declineReason.trim()}
                            onClick={() => void runTaskAction(
                              activeTask._id,
                              () => declineTask(activeTask._id, declineReason.trim()),
                              'Đã báo bận, Leader sẽ xem xét giao lại',
                            )}
                          >
                            Báo bận
                          </button>
                        </label>
                      ) : null}
                    </section>
                  ) : null
                ) : null}
                {canMutateTasks &&
                activeTask.acceptance.status === AcceptanceStatus.Pending &&
                activeTask.statusType !== TaskStatusType.Done &&
                !isAdmin &&
                activeTask.ownerId !== currentUser?.id ? (
                  <p className="project-task-assignment-notice" role="note">
                    Task đang giao cho {memberName(activeTask.ownerId)}. Chỉ người được giao mới
                    có thể tiếp nhận hoặc báo bận.
                    {isProjectLeader
                      ? ' Bạn có thể đổi người phụ trách bằng cách chỉnh sửa task.'
                      : ''}
                  </p>
                ) : null}

                {(activeTask.ownerId === currentUser?.id || isAdmin) &&
                activeTask.acceptance.status === AcceptanceStatus.Accepted &&
                SUBMITTABLE_STATUSES.includes(activeTask.statusType) ? (
                  <section className="project-task-workflow">
                    <h4>Nộp duyệt</h4>
                    <label>
                      Ghi chú cho Leader
                      <textarea
                        rows={2}
                        value={submissionNote}
                        onChange={(event) => setSubmissionNote(event.target.value)}
                        placeholder="Mô tả phần đã hoàn thành..."
                      />
                    </label>
                    <button
                      type="button"
                      className="projects-create-button"
                      disabled={busyTaskId === activeTask._id}
                      onClick={() => void runTaskAction(
                        activeTask._id,
                        () => submitTask(activeTask._id, submissionNote.trim()),
                        'Đã gửi task để duyệt nội bộ',
                      )}
                    >
                      Nộp duyệt
                    </button>
                  </section>
                ) : null}

                {canMutateTasks && canManageTasks && activeTask.statusType === TaskStatusType.InternalReview ? (
                  <section className="project-task-workflow">
                    <h4>Duyệt nội bộ</h4>
                    <label>
                      Ghi chú duyệt
                      <textarea
                        rows={2}
                        value={reviewNote}
                        onChange={(event) => setReviewNote(event.target.value)}
                        placeholder="Ghi chú cho nhân viên (không bắt buộc)..."
                      />
                    </label>
                    <div className="project-task-panel-actions">
                      <button
                        type="button"
                        className="projects-secondary-button"
                        disabled={busyTaskId === activeTask._id}
                        onClick={() => void runTaskAction(
                          activeTask._id,
                          () => reviewTask(activeTask._id, TaskReviewResult.RevisionRequired, reviewNote.trim()),
                          'Đã trả task về chỉnh sửa',
                        )}
                      >
                        Trả về chỉnh sửa
                      </button>
                      <button
                        type="button"
                        className="projects-create-button"
                        disabled={busyTaskId === activeTask._id}
                        onClick={() => void runTaskAction(
                          activeTask._id,
                          () => reviewTask(activeTask._id, TaskReviewResult.Approved, reviewNote.trim()),
                          'Đã duyệt task nội bộ',
                        )}
                      >
                        Duyệt
                      </button>
                    </div>
                  </section>
                ) : null}

                {canMutateTasks && canManageTasks && activeTask.statusType === TaskStatusType.ClientReview ? (
                  <section className="project-task-workflow">
                    <h4>Ghi nhận khách duyệt</h4>
                    <label>
                      Ghi chú phản hồi
                      <textarea
                        rows={2}
                        value={reviewNote}
                        onChange={(event) => setReviewNote(event.target.value)}
                        placeholder="Ghi nhận ý kiến khách hàng..."
                      />
                    </label>
                    <div className="project-task-panel-actions">
                      <button
                        type="button"
                        className="projects-secondary-button"
                        disabled={busyTaskId === activeTask._id}
                        onClick={() => void runTaskAction(
                          activeTask._id,
                          () => reviewClientTask(activeTask._id, TaskReviewResult.RevisionRequired, reviewNote.trim()),
                          'Đã ghi nhận yêu cầu chỉnh sửa',
                        )}
                      >
                        Trả về chỉnh sửa
                      </button>
                      <button
                        type="button"
                        className="projects-create-button"
                        disabled={busyTaskId === activeTask._id}
                        onClick={() => void runTaskAction(
                          activeTask._id,
                          () => reviewClientTask(activeTask._id, TaskReviewResult.Approved, reviewNote.trim()),
                          'Đã ghi nhận khách duyệt',
                        )}
                      >
                        Khách đã duyệt
                      </button>
                    </div>
                  </section>
                ) : null}

                <footer className="project-task-panel-actions project-task-panel-footer">
                  {canManageTasks && canMutateTasks ? (
                    <>
                      <button type="button" className="project-task-archive-button" onClick={() => void archiveSelectedTask()}>
                        Lưu trữ task
                      </button>
                      <button type="button" className="projects-secondary-button" onClick={() => editTask(activeTask)}>
                        Chỉnh sửa task
                      </button>
                    </>
                  ) : null}
                </footer>
              </div>
            ) : (
              <div className="project-task-detail-empty" role="status">
                <p>
                  {taskError
                    ? `Không tải được thông tin task: ${taskError}`
                    : 'Đang tải thông tin task...'}
                </p>
                <button
                  type="button"
                  className="projects-secondary-button"
                  onClick={() => void load()}
                >
                  Tải lại
                </button>
              </div>
            )}
          </aside>
        </div>
      ) : null}
    </>
  );
}
