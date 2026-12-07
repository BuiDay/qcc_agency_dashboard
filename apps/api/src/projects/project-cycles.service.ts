import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  AcceptanceStatus,
  Action,
  ContentType,
  CycleDelayStatus,
  CycleKpiStatus,
  ErrorCode,
  ProjectCycleStatus,
  TaskApprovalStatus,
  TaskStatusType,
  TaskType,
  WorkspaceRole,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { Member } from '../members/schemas/member.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { Task } from '../tasks/schemas/task.schema';
import { Activity } from '../tasks/schemas/activity.schema';
import {
  ConfirmCycleKpiDto,
  CreateProjectCycleDto,
  CycleKpiTargetDto,
  UpdateCycleKpiTargetsDto,
} from './dto/create-project-cycle.dto';
import {
  AcceptProjectCycleDto,
  RequestCycleDelayDto,
  ReviewCycleDelayDto,
  SetCycleAcceptanceDateDto,
} from './dto/project-cycle-action.dto';
import { ProjectCycle, ProjectCycleDocument } from './schemas/project-cycle.schema';
import { ProjectDocument } from './schemas/project.schema';
import { ProjectsService } from './projects.service';
import { ZaloService } from '../zalo/zalo.service';

@Injectable()
export class ProjectCyclesService {
  constructor(
    @InjectModel(ProjectCycle.name)
    private readonly cycles: Model<ProjectCycle>,
    @InjectModel(Task.name)
    private readonly tasks: Model<Task>,
    @InjectModel(Activity.name)
    private readonly activities: Model<Activity>,
    @InjectModel(Member.name)
    private readonly members: Model<Member>,
    private readonly projectsService: ProjectsService,
    private readonly policy: PolicyService,
    private readonly notifications: NotificationsService,
    /** Tin nhóm Zalo của dự án (tuỳ chọn) */
    @Optional() private readonly zalo?: ZaloService,
  ) {}

  async activeCycleId(
    workspaceId: string,
    projectId: Types.ObjectId,
  ): Promise<Types.ObjectId | undefined> {
    const cycle = await this.cycles
      .findOne({
        workspaceId: new Types.ObjectId(workspaceId),
        projectId,
        status: ProjectCycleStatus.Active,
      })
      .sort({ sequence: -1 })
      .select('_id')
      .lean()
      .exec();
    return cycle?._id;
  }

  async assertTaskCycleActive(
    workspaceId: string,
    projectId: Types.ObjectId,
    cycleId?: Types.ObjectId,
  ): Promise<void> {
    if (!cycleId) {
      throw new ConflictException(ErrorCode.ProjectCycleRequired);
    }
    const cycle = await this.cycles
      .findOne({
        _id: cycleId,
        workspaceId: new Types.ObjectId(workspaceId),
        projectId,
      })
      .select('status')
      .lean()
      .exec();
    if (!cycle) throw new NotFoundException(ErrorCode.NotFound);
    if (cycle?.status === ProjectCycleStatus.Accepted) {
      throw new ConflictException(ErrorCode.InvalidTaskTransition);
    }
  }

  async assertTaskDatesWithinCycle(
    workspaceId: string,
    projectId: Types.ObjectId,
    cycleId: Types.ObjectId,
    dates: { dueDate?: Date | null; airAt?: Date | null },
  ): Promise<void> {
    const cycle = await this.cycles
      .findOne({
        _id: cycleId,
        workspaceId: new Types.ObjectId(workspaceId),
        projectId,
      })
      .select('startDate acceptanceDueDate')
      .lean()
      .exec();
    if (!cycle) throw new NotFoundException(ErrorCode.NotFound);

    for (const date of [dates.dueDate, dates.airAt]) {
      if (!date) continue;
      if (
        Number.isNaN(date.getTime()) ||
        this.dateKey(date) < this.dateKey(cycle.startDate) ||
        this.dateKey(date) > this.dateKey(cycle.acceptanceDueDate)
      ) {
        throw new BadRequestException(ErrorCode.ProjectCycleDateOutOfRange);
      }
    }
  }

  async list(actor: Actor, projectId: string) {
    const project = await this.getProject(actor, projectId);
    this.policy.assertCan(
      actor,
      Action.ProjectCyclesRead,
      this.projectsService.resource(project),
    );
    const cycles = await this.cycles
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        projectId: project._id,
      })
      .sort({ sequence: -1 })
      .lean()
      .exec();
    const activeCycle = cycles.find(
      (cycle) => cycle.status === ProjectCycleStatus.Active,
    );
    if (activeCycle) {
      await this.ensureCycleReportTasks(actor, project, activeCycle);
    }
    // Đợt đang chạy: tiến độ KPI tính trực tiếp từ task (đợt đã nghiệm thu dùng kpiResult đã chốt)
    const withKpi = await Promise.all(
      cycles.map(async (cycle) =>
        cycle.status === ProjectCycleStatus.Active && cycle.kpiTargets?.length
          ? { ...cycle, kpiProgress: await this.kpiProgress(actor.workspaceId, cycle) }
          : cycle,
      ),
    );
    if (this.canReadReports(actor, project)) {
      return withKpi;
    }
    return withKpi.map((cycle) => this.withoutReport(cycle));
  }

  /** Leader/Admin sửa mục tiêu KPI khi đợt đang chạy */
  async updateKpiTargets(actor: Actor, projectId: string, cycleId: string, dto: UpdateCycleKpiTargetsDto) {
    const { project, cycle } = await this.getCycle(actor, projectId, cycleId);
    this.assertCanManage(actor, project);
    this.assertActive(cycle);
    const kpiTargets = this.normalizeKpiTargets(dto.kpiTargets);
    const updated = await this.cycles
      .findOneAndUpdate(
        { _id: cycle._id, workspaceId: new Types.ObjectId(actor.workspaceId), status: ProjectCycleStatus.Active },
        { $set: { kpiTargets } },
        { new: true, runValidators: true },
      )
      .lean()
      .exec();
    if (!updated) throw new ConflictException(ErrorCode.InvalidTaskTransition);
    return { ...updated, kpiProgress: await this.kpiProgress(actor.workspaceId, updated) };
  }

  /** Người giám sát chốt KPI của đợt đã nghiệm thu → KPI được ghi nhận chính thức */
  async confirmKpi(actor: Actor, projectId: string, cycleId: string, dto: ConfirmCycleKpiDto) {
    const { project, cycle } = await this.getCycle(actor, projectId, cycleId);
    if (!(project.supervisorIds ?? []).some((id) => id.toString() === actor.userId)) {
      throw new ForbiddenException(ErrorCode.Forbidden);
    }
    if (cycle.status !== ProjectCycleStatus.Accepted || cycle.kpiResult?.status !== CycleKpiStatus.AwaitingConfirm) {
      throw new ConflictException(ErrorCode.InvalidTaskTransition);
    }
    const updated = await this.cycles
      .findOneAndUpdate(
        { _id: cycle._id, workspaceId: new Types.ObjectId(actor.workspaceId), 'kpiResult.status': CycleKpiStatus.AwaitingConfirm },
        {
          $set: {
            'kpiResult.status': CycleKpiStatus.Confirmed,
            'kpiResult.confirmedBy': new Types.ObjectId(actor.userId),
            'kpiResult.confirmedAt': new Date(),
            'kpiResult.confirmNote': dto.note?.trim() ?? '',
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new ConflictException(ErrorCode.InvalidTaskTransition);
    await this.notifications.createForUsers(
      actor,
      project.leaderIds,
      { projectId: project._id, projectCycleId: cycle._id },
      'project_cycle.kpi_confirmed',
      'KPI đợt đã được chốt',
      `Người giám sát đã chốt KPI đợt "${cycle.name}" của dự án "${project.name}": ${this.kpiSummary(updated.kpiResult!.items)}.`,
    );
    return this.canReadReports(actor, project) ? updated : this.withoutReport(updated.toObject?.() ?? updated);
  }

  /** Bỏ mục tiêu 0, mỗi loại nội dung 1 dòng, theo thứ tự enum */
  private normalizeKpiTargets(targets: CycleKpiTargetDto[] = []) {
    const byType = new Map(targets.filter((item) => item.target > 0).map((item) => [item.contentType, item.target]));
    return Object.values(ContentType)
      .filter((type) => byType.has(type))
      .map((contentType) => ({ contentType, target: byType.get(contentType)! }));
  }

  /**
   * Tiến độ KPI: theo từng loại nội dung có mục tiêu – số task lịch lên bài trong đợt (planned)
   * và số đã được xác nhận air (aired).
   */
  async kpiProgress(workspaceId: string, cycle: Pick<ProjectCycle, 'kpiTargets'> & { _id: Types.ObjectId }) {
    if (!cycle.kpiTargets?.length) return [];
    const counts = await this.tasks
      .aggregate<{ _id: ContentType; planned: number; aired: number }>([
        {
          $match: {
            workspaceId: new Types.ObjectId(workspaceId),
            cycleId: cycle._id,
            archived: { $ne: true },
            taskType: TaskType.Publication,
          },
        },
        {
          $group: {
            _id: '$contentType',
            planned: { $sum: 1 },
            aired: { $sum: { $cond: [{ $ifNull: ['$airedAt', false] }, 1, 0] } },
          },
        },
      ])
      .exec();
    const byType = new Map(counts.map((item) => [item._id, item]));
    return cycle.kpiTargets.map(({ contentType, target }) => ({
      contentType,
      target,
      planned: byType.get(contentType)?.planned ?? 0,
      aired: byType.get(contentType)?.aired ?? 0,
    }));
  }

  private kpiSummary(items: { contentType: ContentType; target: number; aired: number }[]) {
    return items.map((item) => `${item.aired}/${item.target} ${item.contentType === ContentType.Video ? 'video' : 'post'}`).join(', ');
  }

  async create(actor: Actor, projectId: string, dto: CreateProjectCycleDto) {
    const project = await this.getProject(actor, projectId);
    this.policy.assertCan(
      actor,
      Action.ProjectCyclesManage,
      this.projectsService.resource(project),
    );
    this.assertDateRange(dto.startDate, dto.acceptanceDueDate);
    const activeCycle = await this.cycles.exists({
      workspaceId: new Types.ObjectId(actor.workspaceId),
      projectId: project._id,
      status: ProjectCycleStatus.Active,
    });
    if (activeCycle) {
      throw new ConflictException(ErrorCode.ProjectCycleActiveExists);
    }

    const lastCycle = await this.cycles
      .findOne({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        projectId: project._id,
      })
      .sort({ sequence: -1 })
      .select('sequence')
      .lean()
      .exec();
    const cycleId = new Types.ObjectId();
    let cycle: ProjectCycleDocument;
    try {
      cycle = await this.cycles.create({
        _id: cycleId,
        workspaceId: new Types.ObjectId(actor.workspaceId),
        projectId: project._id,
        name: dto.name.trim(),
        sequence: (lastCycle?.sequence ?? 0) + 1,
        createdBy: new Types.ObjectId(actor.userId),
        startDate: dto.startDate,
        acceptanceDueDate: dto.acceptanceDueDate,
        status: ProjectCycleStatus.Active,
        kpiTargets: this.normalizeKpiTargets(dto.kpiTargets),
      });
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(ErrorCode.ProjectCycleActiveExists);
      }
      throw error;
    }

    await this.ensureCycleReportTasks(actor, project, cycle);
    return cycle;
  }

  async requestDelay(
    actor: Actor,
    projectId: string,
    cycleId: string,
    dto: RequestCycleDelayDto,
  ) {
    const { project, cycle } = await this.getCycle(actor, projectId, cycleId);
    this.policy.assertCan(
      actor,
      Action.ProjectCyclesRequestDelay,
      this.projectsService.resource(project),
    );
    this.assertActive(cycle);
    if (Date.now() < cycle.acceptanceDueDate.getTime()) {
      throw new BadRequestException(ErrorCode.ProjectCycleDelayNotDue);
    }

    const previousRequest = cycle.delayRequests.at(-1);
    if (
      previousRequest &&
      [CycleDelayStatus.Pending, CycleDelayStatus.Approved].includes(
        previousRequest.status,
      )
    ) {
      throw new ConflictException(ErrorCode.ProjectCycleDelayPending);
    }
    const unfinishedCount = await this.tasks.countDocuments({
      workspaceId: new Types.ObjectId(actor.workspaceId),
      projectId: project._id,
      cycleId: cycle._id,
      archived: { $ne: true },
      statusType: { $ne: TaskStatusType.Done },
    });
    if (!unfinishedCount) {
      throw new BadRequestException(ErrorCode.ProjectCycleNoTasksToDelay);
    }

    const updated = await this.cycles
      .findOneAndUpdate(
        {
          _id: cycle._id,
          workspaceId: new Types.ObjectId(actor.workspaceId),
          status: ProjectCycleStatus.Active,
          acceptanceDueDate: cycle.acceptanceDueDate,
          'delayRequests.status': {
            $nin: [CycleDelayStatus.Pending, CycleDelayStatus.Approved],
          },
        },
        {
          $push: {
            delayRequests: {
              reason: dto.reason.trim(),
              requestedBy: new Types.ObjectId(actor.userId),
              requestedAt: new Date(),
              status: CycleDelayStatus.Pending,
              reviewNote: '',
              previousAcceptanceDueDate: cycle.acceptanceDueDate,
            },
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new ConflictException(ErrorCode.ProjectCycleDelayPending);

    const admins = await this.members
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        role: WorkspaceRole.Admin,
        active: true,
      })
      .select('userId')
      .lean()
      .exec();
    await this.notifications.createForUsers(
      actor,
      admins.map((member) => member.userId as Types.ObjectId),
      { projectId: project._id, projectCycleId: cycle._id },
      'project_cycle.delay_requested',
      'Yêu cầu gia hạn nghiệm thu',
      `Leader đã gửi lý do gia hạn cho đợt "${cycle.name}" của dự án "${project.name}".`,
    );
    return updated;
  }

  async approveDelay(
    actor: Actor,
    projectId: string,
    cycleId: string,
    requestId: string,
    dto: ReviewCycleDelayDto,
    approved: boolean,
  ) {
    const { project, cycle } = await this.getCycle(actor, projectId, cycleId);
    this.policy.assertCan(
      actor,
      Action.ProjectCyclesReviewDelay,
      this.projectsService.resource(project),
    );
    if (!Types.ObjectId.isValid(requestId)) {
      throw new NotFoundException(ErrorCode.NotFound);
    }
    if (!approved && !dto.note?.trim()) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const status = approved
      ? CycleDelayStatus.Approved
      : CycleDelayStatus.Rejected;
    const updated = await this.cycles
      .findOneAndUpdate(
        {
          _id: cycle._id,
          workspaceId: new Types.ObjectId(actor.workspaceId),
          'delayRequests._id': new Types.ObjectId(requestId),
          'delayRequests.status': CycleDelayStatus.Pending,
        },
        {
          $set: {
            'delayRequests.$.status': status,
            'delayRequests.$.reviewedBy': new Types.ObjectId(actor.userId),
            'delayRequests.$.reviewedAt': new Date(),
            'delayRequests.$.reviewNote': dto.note?.trim() ?? '',
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new ConflictException(ErrorCode.InvalidTaskTransition);

    const recipients = project.leaderIds;
    await this.notifications.createForUsers(
      actor,
      recipients,
      { projectId: project._id, projectCycleId: cycle._id },
      approved
        ? 'project_cycle.delay_approved'
        : 'project_cycle.delay_rejected',
      approved ? 'Yêu cầu gia hạn đã được duyệt' : 'Yêu cầu gia hạn bị từ chối',
      approved
        ? `Admin đã duyệt gia hạn đợt "${cycle.name}". Hãy chọn hạn nghiệm thu mới.`
        : `Admin đã từ chối gia hạn đợt "${cycle.name}".${dto.note?.trim() ? ` Lý do: ${dto.note.trim()}` : ''}`,
    );
    return updated;
  }

  async setAcceptanceDate(
    actor: Actor,
    projectId: string,
    cycleId: string,
    requestId: string,
    dto: SetCycleAcceptanceDateDto,
  ) {
    const { project, cycle } = await this.getCycle(actor, projectId, cycleId);
    this.policy.assertCan(
      actor,
      Action.ProjectCyclesSetAcceptanceDate,
      this.projectsService.resource(project),
    );
    this.assertActive(cycle);
    if (!Types.ObjectId.isValid(requestId)) {
      throw new NotFoundException(ErrorCode.NotFound);
    }
    const request = cycle.delayRequests.find(
      (item) => item._id.toString() === requestId,
    );
    if (!request || request.status !== CycleDelayStatus.Approved) {
      throw new ConflictException(ErrorCode.ProjectCycleDelayNotApproved);
    }
    const nextDueDate = dto.acceptanceDueDate;
    if (
      nextDueDate.getTime() <= Date.now() ||
      nextDueDate.getTime() <= cycle.acceptanceDueDate.getTime()
    ) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }

    const updated = await this.cycles
      .findOneAndUpdate(
        {
          _id: cycle._id,
          workspaceId: new Types.ObjectId(actor.workspaceId),
          'delayRequests._id': new Types.ObjectId(requestId),
          'delayRequests.status': CycleDelayStatus.Approved,
        },
        {
          $set: {
            acceptanceDueDate: nextDueDate,
            'delayRequests.$.status': CycleDelayStatus.Applied,
            'delayRequests.$.newAcceptanceDueDate': nextDueDate,
            'delayRequests.$.dateSetBy': new Types.ObjectId(actor.userId),
            'delayRequests.$.dateSetAt': new Date(),
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new ConflictException(ErrorCode.ProjectCycleDelayNotApproved);
    await this.ensureCycleReportTasks(actor, project, updated);
    return updated;
  }

  async accept(
    actor: Actor,
    projectId: string,
    cycleId: string,
    dto: AcceptProjectCycleDto,
  ) {
    const { project, cycle } = await this.getCycle(actor, projectId, cycleId);
    this.assertCanManage(actor, project);
    this.assertActive(cycle);
    const latestRequest = cycle.delayRequests.at(-1);
    if (
      latestRequest &&
      [CycleDelayStatus.Pending, CycleDelayStatus.Approved].includes(
        latestRequest.status,
      )
    ) {
      throw new ConflictException(ErrorCode.ProjectCycleDelayPending);
    }

    const tasks = await this.tasks
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        projectId: project._id,
        cycleId: cycle._id,
        archived: { $ne: true },
      })
      .select('statusType dueDate completedAt ownerId')
      .lean()
      .exec();
    const completedCount = tasks.filter(
      (task) => task.statusType === TaskStatusType.Done,
    ).length;
    if (completedCount !== tasks.length) {
      throw new ConflictException(ErrorCode.ProjectCycleTasksIncomplete);
    }

    const statusCounts = new Map<TaskStatusType, number>();
    const assigneeCounts = new Map<string, { taskCount: number; completedCount: number }>();
    let overdueCount = 0;
    const acceptedAt = new Date();
    for (const task of tasks) {
      statusCounts.set(task.statusType, (statusCounts.get(task.statusType) ?? 0) + 1);
      const ownerId = task.ownerId.toString();
      const ownerCount = assigneeCounts.get(ownerId) ?? {
        taskCount: 0,
        completedCount: 0,
      };
      ownerCount.taskCount += 1;
      if (task.statusType === TaskStatusType.Done) ownerCount.completedCount += 1;
      assigneeCounts.set(ownerId, ownerCount);
      const completionTime = task.completedAt ?? acceptedAt;
      if (task.dueDate && task.dueDate < completionTime) overdueCount += 1;
    }
    const reportSnapshot = {
      taskCount: tasks.length,
      completedCount,
      overdueCount,
      statusCounts: [...statusCounts].map(([statusType, count]) => ({
        statusType,
        count,
      })),
      assigneeCounts: [...assigneeCounts].map(([userId, counts]) => ({
        userId: new Types.ObjectId(userId),
        ...counts,
      })),
    };
    // KPI: chốt số liệu lúc nghiệm thu. Dự án có giám sát → chờ giám sát chốt mới ghi nhận chính thức.
    const kpiItems = await this.kpiProgress(actor.workspaceId, cycle);
    const supervised = (project.supervisorIds ?? []).length > 0;
    const kpiResult = kpiItems.length
      ? {
          items: kpiItems,
          achieved: kpiItems.every((item) => item.aired >= item.target),
          recordedAt: acceptedAt,
          status: supervised ? CycleKpiStatus.AwaitingConfirm : CycleKpiStatus.Confirmed,
          ...(supervised ? {} : { confirmedBy: new Types.ObjectId(actor.userId), confirmedAt: acceptedAt }),
          confirmNote: '',
        }
      : undefined;
    const updated = await this.cycles
      .findOneAndUpdate(
        {
          _id: cycle._id,
          workspaceId: new Types.ObjectId(actor.workspaceId),
          status: ProjectCycleStatus.Active,
        },
        {
          $set: {
            status: ProjectCycleStatus.Accepted,
            acceptedAt,
            acceptedBy: new Types.ObjectId(actor.userId),
            acceptanceNote: dto.note?.trim() ?? '',
            reportSnapshot,
            ...(kpiResult ? { kpiResult } : {}),
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new ConflictException(ErrorCode.ProjectCycleActiveExists);
    this.zalo?.notifyProjectGroup(
      project.workspaceId,
      project._id,
      `🏁 Đã nghiệm thu đợt "${cycle.name}"${kpiResult ? ` – KPI: ${this.kpiSummary(kpiResult.items)}` : ''}`,
      { projectCycleId: cycle._id },
    );
    if (kpiResult?.status === CycleKpiStatus.AwaitingConfirm) {
      await this.notifications.createForUsers(
        actor,
        project.supervisorIds,
        { projectId: project._id, projectCycleId: cycle._id },
        'project_cycle.kpi_confirm_requested',
        'Cần chốt KPI đợt',
        `Đợt "${cycle.name}" của dự án "${project.name}" đã nghiệm thu: ${this.kpiSummary(kpiResult.items)}${kpiResult.achieved ? ' – đạt KPI' : ' – CHƯA đạt KPI'}. KPI chỉ được ghi nhận sau khi bạn chốt.`,
      );
    }
    if (this.canReadReports(actor, project)) return updated;
    return this.withoutReport(updated.toObject?.() ?? updated);
  }

  private canReadReports(actor: Actor, project: ProjectDocument): boolean {
    return this.policy.can(
      actor,
      Action.ProjectCyclesReportRead,
      this.projectsService.resource(project),
    );
  }

  private withoutReport<
    T extends {
      acceptedBy?: unknown;
      acceptanceNote: string;
      reportSnapshot?: unknown;
    },
  >(cycle: T) {
    return {
      ...cycle,
      acceptedBy: undefined,
      acceptanceNote: '',
      reportSnapshot: undefined,
    };
  }

  private async getProject(actor: Actor, projectId: string): Promise<ProjectDocument> {
    const project = await this.projectsService.findActive(actor, projectId);
    this.policy.assertCan(
      actor,
      Action.ProjectCyclesRead,
      this.projectsService.resource(project),
    );
    return project;
  }

  private async ensureCycleReportTasks(
    actor: Actor,
    project: ProjectDocument,
    cycle: Pick<
      ProjectCycleDocument,
      '_id' | 'name' | 'startDate' | 'acceptanceDueDate'
    >,
  ) {
    const leaders = project.leaderIds;
    if (!leaders.length) return;

    const weeklyDates = this.mondayDates(cycle.startDate, cycle.acceptanceDueDate);
    const weeklyTasks = weeklyDates.map((date) => ({
      title: `Báo cáo tiến độ công việc – ${cycle.name} – ${this.formatDate(date)}`,
      description:
        'Cập nhật việc đã hoàn thành, đang thực hiện, vướng mắc và kế hoạch tuần tới.',
      dueDate: date,
    }));
    const finalTask = {
      title: `Báo cáo tổng kết đợt – ${cycle.name}`,
      description:
        'Tổng hợp kết quả toàn đợt, công việc còn tồn đọng, vướng mắc và đề xuất cho đợt tiếp theo.',
      dueDate: cycle.acceptanceDueDate,
    };
    const reportTasks = [...weeklyTasks, finalTask];
    const titles = reportTasks.map((task) => task.title);
    const existing = await this.tasks
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        projectId: project._id,
        cycleId: cycle._id,
        ownerId: { $in: leaders },
        title: { $in: titles },
      })
      .select('title ownerId dueDate')
      .lean()
      .exec();
    const existingKeys = new Set(
      existing.map((task) => `${task.ownerId.toString()}:${task.title}`),
    );

    for (const leaderId of leaders) {
      for (const reportTask of reportTasks) {
        const key = `${leaderId.toString()}:${reportTask.title}`;
        if (existingKeys.has(key)) continue;
        const task = await this.createCycleReportTask(
          actor,
          project,
          cycle,
          leaderId,
          reportTask,
        );
        existingKeys.add(key);
        await this.activities.create({
          workspaceId: task.workspaceId,
          projectId: task.projectId,
          taskId: task._id,
          actorId: new Types.ObjectId(actor.userId),
          type: 'task.created',
          data: {
            title: task.title,
            ownerId: leaderId.toString(),
            cycleId: cycle._id.toString(),
            taskType: TaskType.Normal,
            source: 'project_cycle_report',
          },
        });
        await this.notifications.createForUsers(
          actor,
          [leaderId],
          {
            taskId: task._id,
            projectId: project._id,
            projectCycleId: cycle._id,
          },
          'task.created',
          'Bạn được giao task mới',
          `Task "${task.title}" đã được giao cho bạn.`,
        );
      }
    }

    const finalTitle = finalTask.title;
    const existingFinalTasks = existing.filter(
      (task) => task.title === finalTitle,
    );
    for (const task of existingFinalTasks) {
      if (task.dueDate?.getTime() === cycle.acceptanceDueDate.getTime()) continue;
      const updatedTask = await this.tasks
        .findOneAndUpdate(
          {
            workspaceId: new Types.ObjectId(actor.workspaceId),
            projectId: project._id,
            cycleId: cycle._id,
            ownerId: task.ownerId,
            title: finalTitle,
          },
          { $set: { dueDate: cycle.acceptanceDueDate } },
          { new: true },
        )
        .exec();
      if (!updatedTask) continue;
      await this.activities.create({
        workspaceId: updatedTask.workspaceId,
        projectId: updatedTask.projectId,
        taskId: updatedTask._id,
        actorId: new Types.ObjectId(actor.userId),
        type: 'task.updated',
        data: {
          dueDate: {
            from: task.dueDate,
            to: cycle.acceptanceDueDate,
          },
          source: 'project_cycle_report',
        },
      });
    }
  }

  private async createCycleReportTask(
    actor: Actor,
    project: ProjectDocument,
    cycle: Pick<
      ProjectCycleDocument,
      '_id' | 'name' | 'startDate' | 'acceptanceDueDate'
    >,
    leaderId: Types.ObjectId,
    reportTask: { title: string; description: string; dueDate: Date },
  ) {
    const last = await this.tasks
      .findOne({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        projectId: project._id,
        statusType: TaskStatusType.Todo,
        archived: { $ne: true },
      })
      .sort({ position: -1 })
      .select('position')
      .lean()
      .exec();
    const { generateKeyBetween } = await import('fractional-indexing');
    const task = await this.tasks.create({
      workspaceId: new Types.ObjectId(actor.workspaceId),
      projectId: project._id,
      cycleId: cycle._id,
      taskType: TaskType.Normal,
      position: generateKeyBetween(last?.position ?? null, null),
      title: reportTask.title,
      description: reportTask.description,
      statusType: TaskStatusType.Todo,
      ownerId: leaderId,
      collaboratorIds: [],
      dueDate: reportTask.dueDate,
      acceptance: { status: AcceptanceStatus.Pending },
      approvalStatus: TaskApprovalStatus.Pending,
      reviewHistory: [],
      revisionCount: 0,
      statusChangedAt: new Date(),
      archived: false,
    });
    return task;
  }

  private async getCycle(actor: Actor, projectId: string, cycleId: string) {
    const project = await this.getProject(actor, projectId);
    if (!Types.ObjectId.isValid(cycleId)) {
      throw new NotFoundException(ErrorCode.NotFound);
    }
    const cycle = await this.cycles
      .findOne({
        _id: new Types.ObjectId(cycleId),
        workspaceId: new Types.ObjectId(actor.workspaceId),
        projectId: project._id,
      })
      .exec();
    if (!cycle) throw new NotFoundException(ErrorCode.NotFound);
    return { project, cycle };
  }

  private assertCanManage(actor: Actor, project: ProjectDocument) {
    this.policy.assertCan(
      actor,
      Action.ProjectCyclesManage,
      this.projectsService.resource(project),
    );
  }

  private assertActive(cycle: ProjectCycleDocument) {
    if (cycle.status !== ProjectCycleStatus.Active) {
      throw new ConflictException(ErrorCode.InvalidTaskTransition);
    }
  }

  private assertDateRange(startDate: Date, acceptanceDueDate: Date) {
    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(acceptanceDueDate.getTime()) ||
      acceptanceDueDate.getTime() < startDate.getTime()
    ) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }

  private dateKey(date: Date): string {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const values = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );
    return `${values.year}-${values.month}-${values.day}`;
  }

  private mondayDates(startDate: Date, endDate: Date): Date[] {
    const current = new Date(`${this.dateKey(startDate)}T00:00:00.000Z`);
    const end = new Date(`${this.dateKey(endDate)}T00:00:00.000Z`);
    const dates: Date[] = [];
    while (current.getTime() <= end.getTime()) {
      if (current.getUTCDay() === 1) dates.push(new Date(current));
      current.setUTCDate(current.getUTCDate() + 1);
    }
    return dates;
  }

  private formatDate(date: Date): string {
    const [year, month, day] = this.dateKey(date).split('-');
    return `${day}/${month}/${year}`;
  }
}
