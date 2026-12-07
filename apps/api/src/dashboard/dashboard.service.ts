import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  AcceptanceStatus,
  Action,
  CycleDelayStatus,
  DueDateChangeStatus,
  LeadStatus,
  OPEN_DUE_DATE_STATUSES,
  ProjectCycleStatus,
  TaskStatusType,
  TASK_STATUS_ORDER,
  TaskType,
  WorkspaceRole,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { dayKey, isPastDue } from '../common/utils/day-key';
import { Member } from '../members/schemas/member.schema';
import { ProjectCycle } from '../projects/schemas/project-cycle.schema';
import { Project } from '../projects/schemas/project.schema';
import { TaskKpiService } from '../tasks/task-kpi.service';
import { Task } from '../tasks/schemas/task.schema';
import { User } from '../users/schemas/user.schema';
import { Lead } from '../leads/schemas/lead.schema';

const DAY = 86_400_000;
/** Số ngày từ ngày a đến ngày b (theo giờ VN), âm nếu b trước a */
const daysBetween = (from: Date, to: Date) =>
  Math.round((Date.parse(dayKey(to)) - Date.parse(dayKey(from))) / DAY);

/**
 * Số liệu trang Tổng quan cho Admin: chỉ tính dự án đang hoạt động và đợt đang thực hiện.
 * Một lần gọi trả đủ dữ liệu để trang tải nhanh (không gọi nhiều API).
 */
@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Project.name) private readonly projects: Model<Project>,
    @InjectModel(ProjectCycle.name) private readonly cycles: Model<ProjectCycle>,
    @InjectModel(Member.name) private readonly members: Model<Member>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly policy: PolicyService,
    private readonly kpi: TaskKpiService,
    @InjectModel(Lead.name) private readonly leads: Model<Lead>,
  ) {}

  async overview(actor: Actor) {
    this.policy.assertCan(actor, Action.DashboardRead, { workspaceId: actor.workspaceId });
    const workspaceId = new Types.ObjectId(actor.workspaceId);
    const now = new Date();
    const today = dayKey(now);
    const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+07:00`);

    const projects = await this.projects.find({ workspaceId, archived: false }).lean().exec();
    const projectIds = projects.map((project) => project._id);
    const [cycles, tasks, doneThisMonth, kpi, leadSummary] = await Promise.all([
      this.cycles.find({ workspaceId, projectId: { $in: projectIds }, status: ProjectCycleStatus.Active }).lean().exec(),
      this.tasks
        .find({ workspaceId, projectId: { $in: projectIds }, archived: { $ne: true } })
        .select('projectId cycleId title ownerId statusType dueDate acceptance statusChangedAt dueDateHistory taskType airAt completedAt contentType airedAt')
        .lean()
        .exec(),
      this.tasks.countDocuments({ workspaceId, archived: { $ne: true }, completedAt: { $gte: monthStart } }).exec(),
      this.kpi.monthly(actor),
      this.leadSummary(workspaceId, monthStart),
    ]);
    // Chỉ task thuộc đợt đang thực hiện (đợt đã nghiệm thu là lịch sử)
    const activeCycleIds = new Set(cycles.map((cycle) => cycle._id.toString()));
    const current = tasks.filter((task) => task.cycleId && activeCycleIds.has(task.cycleId.toString()));
    const open = current.filter((task) => task.statusType !== TaskStatusType.Done);
    const declined = (task: (typeof tasks)[number]) => task.acceptance?.status === AcceptanceStatus.Declined;
    const overdue = (task: (typeof tasks)[number]) =>
      task.statusType !== TaskStatusType.Done && !declined(task) && isPastDue(task.dueDate, now);

    // Tên + vai trò của mọi người xuất hiện trong số liệu
    const userIds = new Set<string>();
    projects.forEach((project) => project.leaderIds.forEach((id) => userIds.add(id.toString())));
    current.forEach((task) => userIds.add(task.ownerId.toString()));
    cycles.forEach((cycle) => cycle.delayRequests.forEach((request) => userIds.add(request.requestedBy.toString())));
    const ids = [...userIds].map((id) => new Types.ObjectId(id));
    const [users, members] = await Promise.all([
      this.users.find({ _id: { $in: ids } }).select('name').lean().exec(),
      this.members.find({ workspaceId, userId: { $in: ids } }).select('userId role').lean().exec(),
    ]);
    const nameOf = new Map(users.map((user) => [user._id.toString(), user.name]));
    const roleOf = new Map(members.map((member) => [member.userId.toString(), member.role]));
    const person = (id: Types.ObjectId | string) => ({
      userId: id.toString(),
      name: nameOf.get(id.toString()) ?? 'Không rõ',
      role: (roleOf.get(id.toString()) ?? null) as WorkspaceRole | null,
    });
    const projectById = new Map(projects.map((project) => [project._id.toString(), project]));
    const taskRef = (task: (typeof tasks)[number]) => ({
      taskId: task._id.toString(),
      projectId: task.projectId.toString(),
      projectName: projectById.get(task.projectId.toString())?.name ?? '',
      title: task.title,
      owner: person(task.ownerId),
      dueDate: task.dueDate ?? null,
    });

    const evaluated = kpi.rows.reduce((sum, row) => sum + row.onTime + row.late + row.lateOpen, 0);
    const onTime = kpi.rows.reduce((sum, row) => sum + row.onTime, 0);

    const counts = {
      activeProjects: projects.length,
      projectsWithoutCycle: projects.filter((project) => !cycles.some((cycle) => cycle.projectId.equals(project._id))).length,
      openTasks: open.length,
      overdue: open.filter(overdue).length,
      dueToday: open.filter((task) => task.dueDate && dayKey(task.dueDate) === today).length,
      dueNext7Days: open.filter((task) => {
        if (!task.dueDate) return false;
        const diff = daysBetween(now, task.dueDate);
        return diff >= 0 && diff <= 7;
      }).length,
      pendingAcceptance: open.filter((task) => task.acceptance?.status === AcceptanceStatus.Pending).length,
      declined: open.filter(declined).length,
      internalReview: open.filter((task) => task.statusType === TaskStatusType.InternalReview).length,
      clientReview: open.filter((task) => task.statusType === TaskStatusType.ClientReview).length,
      revision: open.filter((task) => task.statusType === TaskStatusType.Revision).length,
      doneThisMonth,
      onTimeRate: evaluated ? Math.round((onTime / evaluated) * 100) : null,
      lateThisMonth: kpi.rows.reduce((sum, row) => sum + row.late + row.lateOpen, 0),
    };

    const statusBreakdown = TASK_STATUS_ORDER.map((statusType) => ({
      statusType,
      count: current.filter((task) => task.statusType === statusType).length,
    }));

    // Việc cần Admin xử lý / để mắt tới
    const rescheduleRequests = current.flatMap((task) => {
      const request = (task.dueDateHistory ?? []).find((item) => OPEN_DUE_DATE_STATUSES.includes(item.status));
      if (!request) return [];
      const project = projectById.get(task.projectId.toString());
      const waitingSupervisor = request.status === DueDateChangeStatus.LeaderApproved;
      return [{
        ...taskRef(task),
        newDueDate: request.newDueDate,
        reason: request.reason,
        status: request.status,
        // Admin duyệt được bước Leader; bước giám sát chỉ người giám sát
        needsMe: !waitingSupervisor || (project?.supervisorIds ?? []).some((id) => id.toString() === actor.userId),
      }];
    });
    const cycleDelays = cycles.flatMap((cycle) =>
      cycle.delayRequests
        .filter((request) => request.status === CycleDelayStatus.Pending)
        .map((request) => ({
          projectId: cycle.projectId.toString(),
          projectName: projectById.get(cycle.projectId.toString())?.name ?? '',
          cycleId: cycle._id.toString(),
          cycleName: cycle.name,
          reason: request.reason,
          requestedBy: person(request.requestedBy),
          requestedAt: request.requestedAt,
          acceptanceDueDate: cycle.acceptanceDueDate,
        })),
    );
    const declinedTasks = open.filter(declined).map((task) => ({ ...taskRef(task), reason: task.acceptance?.reason ?? '' }));

    // Tiến độ từng dự án (rủi ro cao lên đầu)
    const projectRows = projects
      .map((project) => {
        const cycle = cycles.find((item) => item.projectId.equals(project._id));
        const list = current.filter((task) => task.projectId.equals(project._id));
        const done = list.filter((task) => task.statusType === TaskStatusType.Done).length;
        return {
          projectId: project._id.toString(),
          name: project.name,
          serviceType: project.serviceType ?? '',
          leaders: project.leaderIds.map(person),
          cycle: cycle
            ? { cycleId: cycle._id.toString(), name: cycle.name, acceptanceDueDate: cycle.acceptanceDueDate, daysLeft: daysBetween(now, cycle.acceptanceDueDate) }
            : null,
          total: list.length,
          done,
          overdue: list.filter(overdue).length,
          clientReview: list.filter((task) => task.statusType === TaskStatusType.ClientReview).length,
          progress: list.length ? Math.round((done / list.length) * 100) : 0,
          // KPI đợt: số đã air / mục tiêu theo loại nội dung
          kpi: (cycle?.kpiTargets ?? []).map(({ contentType, target }) => {
            const items = list.filter((task) => task.taskType === TaskType.Publication && task.contentType === contentType);
            return { contentType, target, planned: items.length, aired: items.filter((task) => task.airedAt).length };
          }),
        };
      })
      .sort(
        (a, b) =>
          b.overdue - a.overdue ||
          (a.cycle?.daysLeft ?? Infinity) - (b.cycle?.daysLeft ?? Infinity) ||
          a.name.localeCompare(b.name, 'vi'),
      );

    // Chờ khách lâu nhất
    const clientWaits = open
      .filter((task) => task.statusType === TaskStatusType.ClientReview)
      .map((task) => ({ ...taskRef(task), waitingDays: Math.max(0, daysBetween(task.statusChangedAt ?? now, now)) }))
      .sort((a, b) => b.waitingDays - a.waitingDays)
      .slice(0, 6);

    // Nhân sự đang quá tải / nhiều việc trễ
    const byOwner = new Map<string, { open: number; overdue: number; pending: number }>();
    for (const task of open) {
      const key = task.ownerId.toString();
      const item = byOwner.get(key) ?? { open: 0, overdue: 0, pending: 0 };
      item.open += 1;
      if (overdue(task)) item.overdue += 1;
      if (task.acceptance?.status === AcceptanceStatus.Pending) item.pending += 1;
      byOwner.set(key, item);
    }
    const people = [...byOwner.entries()]
      .map(([userId, item]) => ({ ...person(userId), ...item }))
      .sort((a, b) => b.overdue - a.overdue || b.open - a.open)
      .slice(0, 8);

    return {
      generatedAt: now,
      month: kpi.month,
      counts,
      statusBreakdown,
      attention: { rescheduleRequests, cycleDelays, declinedTasks },
      projects: projectRows,
      clientWaits,
      people,
      leads: leadSummary,
    };
  }

  /** Khách hàng tiềm năng từ landing page: số brief mới chưa liên hệ, brief trong tháng, 5 brief gần nhất */
  private async leadSummary(workspaceId: Types.ObjectId, monthStart: Date) {
    const [newCount, thisMonth, recent] = await Promise.all([
      this.leads.countDocuments({ workspaceId, status: LeadStatus.New }).exec(),
      this.leads.countDocuments({ workspaceId, createdAt: { $gte: monthStart } }).exec(),
      this.leads
        .find({ workspaceId })
        .sort({ createdAt: -1 })
        .limit(5)
        .select('brand industry name phone budget package status createdAt')
        .lean()
        .exec(),
    ]);
    return {
      newCount,
      thisMonth,
      recent: recent.map((lead) => ({
        leadId: lead._id.toString(),
        brand: lead.brand,
        industry: lead.industry,
        name: lead.name,
        phone: lead.phone,
        budget: lead.budget,
        package: lead.package,
        status: lead.status,
        createdAt: (lead as unknown as { createdAt: Date }).createdAt,
      })),
    };
  }
}
