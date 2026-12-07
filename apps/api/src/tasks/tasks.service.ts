import {
  BadRequestException,
  Optional,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  AcceptanceStatus,
  Action,
  CONTENT_TYPE_LABELS,
  ContentType,
  DueDateChangeSource,
  DELIVERED_STATUSES,
  DueDateChangeStatus,
  ErrorCode,
  OPEN_DUE_DATE_STATUSES,
  STAFF_LOCKED_STATUSES,
  TaskApprovalStatus,
  TaskReviewResult,
  TASK_STATUS_LABELS,
  TaskStatusType,
  TaskType,
  WorkspaceRole,
  isWorkspaceStaffRole,
} from '@qcc/shared';
import {
  FilterQuery,
  Model,
  Types,
  UpdateQuery,
} from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { dayKey, isPastDue } from '../common/utils/day-key';
import { PolicyService } from '../common/policy/policy.service';
import { Member } from '../members/schemas/member.schema';
import { ProjectDocument } from '../projects/schemas/project.schema';
import { ProjectsService } from '../projects/projects.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { MoveTaskDto } from './dto/move-task.dto';
import { MarkAiredDto, RescheduleTaskDto, ReviewRescheduleDto, ReviewTaskDto } from './dto/task-action.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { Activity } from './schemas/activity.schema';
import {
  Task,
  TaskDocument,
  TaskReview,
  DueDateChange,
} from './schemas/task.schema';
import { TaskWorkflowService } from './task-workflow.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ProjectCyclesService } from '../projects/project-cycles.service';
import { ZaloService, ZaloTaskInfo } from '../zalo/zalo.service';

@Injectable()
export class TasksService {
  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Activity.name) private readonly activities: Model<Activity>,
    @InjectModel(Member.name) private readonly members: Model<Member>,
    private readonly policy: PolicyService,
    private readonly workflow: TaskWorkflowService,
    private readonly projectsService: ProjectsService,
    private readonly notifications: NotificationsService,
    private readonly projectCycles: ProjectCyclesService,
    /** Tin nhóm Zalo của dự án (tuỳ chọn) */
    @Optional() private readonly zalo?: ZaloService,
  ) {}

  async create(actor: Actor, dto: CreateTaskDto) {
    const project = await this.projectsService.findActive(actor, dto.projectId);
    this.policy.assertCan(
      actor,
      Action.TasksCreate,
      this.projectsService.resource(project),
    );
    await this.assertWorkspaceUsers(actor, [
      dto.ownerId,
      ...(dto.collaboratorIds ?? []),
      ...(dto.reviewerId ? [dto.reviewerId] : []),
    ]);
    this.assertProjectUsers(project, [
      dto.ownerId,
      ...(dto.collaboratorIds ?? []),
      ...(dto.reviewerId ? [dto.reviewerId] : []),
    ]);
    this.assertReviewerNotOwner(dto.reviewerId, dto.ownerId);
    const taskType = dto.taskType ?? TaskType.Normal;
    if (taskType === TaskType.Publication && !dto.airAt) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    if (taskType === TaskType.Normal && dto.airAt) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    // Lịch lên bài phải chọn loại nội dung (post/video) để đếm KPI đợt
    if (taskType === TaskType.Publication && !dto.contentType) {
      throw new BadRequestException(ErrorCode.TaskContentTypeRequired);
    }

    const projectId = new Types.ObjectId(dto.projectId);
    const cycleId = await this.projectCycles.activeCycleId(
      actor.workspaceId,
      projectId,
    );
    if (!cycleId) {
      throw new ConflictException(ErrorCode.ProjectCycleRequired);
    }
    await this.projectCycles.assertTaskDatesWithinCycle(
      actor.workspaceId,
      projectId,
      cycleId,
      { dueDate: dto.dueDate, airAt: dto.airAt },
    );
    const previousTaskId = dto.previousTaskId
      ? await this.assertPreviousTask(actor, projectId, dto.previousTaskId)
      : undefined;
    const taskFields = { ...dto };
    delete taskFields.taskType;
    delete taskFields.airAt;
    delete taskFields.contentType;
    delete taskFields.previousTaskId;
    delete taskFields.reviewerId;
    const position = await this.nextPosition(
      actor.workspaceId,
      projectId,
      TaskStatusType.Todo,
    );
    const task = await this.tasks.create({
      ...taskFields,
      workspaceId: new Types.ObjectId(actor.workspaceId),
      projectId,
      cycleId,
      archived: false,
      taskType,
      ...(dto.airAt ? { airAt: dto.airAt } : {}),
      ...(taskType === TaskType.Publication && dto.contentType ? { contentType: dto.contentType } : {}),
      ...(previousTaskId ? { previousTaskId } : {}),
      ...(dto.reviewerId ? { reviewerId: new Types.ObjectId(dto.reviewerId) } : {}),
      ownerId: new Types.ObjectId(dto.ownerId),
      createdBy: new Types.ObjectId(actor.userId),
      collaboratorIds: (dto.collaboratorIds ?? []).map(
        (id) => new Types.ObjectId(id),
      ),
      ...(dto.clientId ? { clientId: new Types.ObjectId(dto.clientId) } : {}),
      position,
      statusType: TaskStatusType.Todo,
      acceptance: { status: AcceptanceStatus.Pending },
      approvalStatus: TaskApprovalStatus.Pending,
      statusChangedAt: new Date(),
      assignedAt: new Date(),
    });
    await this.log(actor, task, 'task.created', {
      title: task.title,
      ownerId: task.ownerId.toString(),
      ...(task.cycleId ? { cycleId: task.cycleId.toString() } : {}),
      taskType: task.taskType,
      ...(previousTaskId ? { previousTaskId: previousTaskId.toString() } : {}),
    });
    return task;
  }

  async list(actor: Actor, query: ListTasksQueryDto) {
    if (query.projectId) {
      const project = await this.projectsService.findActive(actor, query.projectId);
      this.policy.assertCan(
        actor,
        Action.TasksRead,
        this.projectsService.resource(project),
      );
    } else {
      this.policy.assertCan(actor, Action.TasksRead, {
        workspaceId: actor.workspaceId,
      });
    }
    if (
      query.dueFrom &&
      query.dueTo &&
      query.dueFrom.getTime() > query.dueTo.getTime()
    ) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }

    const filter: FilterQuery<Task> = {
      workspaceId: new Types.ObjectId(actor.workspaceId),
      archived: { $ne: true },
    };
    if (query.projectId) filter.projectId = new Types.ObjectId(query.projectId);
    if (query.cycleId) filter.cycleId = new Types.ObjectId(query.cycleId);
    if (query.ownerId) filter.ownerId = new Types.ObjectId(query.ownerId);
    if (query.reviewerId) filter.reviewerId = new Types.ObjectId(query.reviewerId);
    if (query.statusType) filter.statusType = query.statusType;
    if (query.taskType) filter.taskType = query.taskType;
    if (query.dueFrom || query.dueTo) {
      filter.dueDate = {
        ...(query.dueFrom ? { $gte: query.dueFrom } : {}),
        ...(query.dueTo ? { $lte: query.dueTo } : {}),
      };
    }
    return this.tasks.find(filter).sort({ position: 1, _id: 1 }).lean().exec();
  }

  async workload(actor: Actor) {
    if (
      actor.role !== WorkspaceRole.Admin &&
      !isWorkspaceStaffRole(actor.role)
    ) {
      throw new ForbiddenException(ErrorCode.Forbidden);
    }

    const projects = await this.projectsService.list(actor);
    const visibleProjectIds =
      actor.role === WorkspaceRole.Admin
        ? projects.map((project) => project._id)
        : projects
            .filter((project) =>
              project.leaderIds.some(
                (leaderId) => leaderId.toString() === actor.userId,
              ),
            )
            .map((project) => project._id);

    if (!visibleProjectIds.length) return [];

    const tasks = await this.tasks
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        projectId: { $in: visibleProjectIds },
        archived: { $ne: true },
      })
      .populate('ownerId', 'name email')
      .lean()
      .exec();

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    const byUser = new Map<string, {
      userId: string;
      name: string;
      email: string;
      total: number;
      pending: number;
      overdue: number;
      dueToday: number;
      inProgress: number;
      done: number;
    }>();

    for (const task of tasks) {
      const owner = task.ownerId as unknown;
      const ownerData =
        typeof owner === 'object' &&
        owner !== null &&
        '_id' in owner
          ? owner as { _id: Types.ObjectId; name: string; email: string }
          : null;
      const userId = ownerData
        ? ownerData._id.toString()
        : (owner as Types.ObjectId).toString();
      if (!byUser.has(userId)) {
        byUser.set(userId, {
          userId,
          name: ownerData?.name ?? 'Không rõ',
          email: ownerData?.email ?? '',
          total: 0,
          pending: 0,
          overdue: 0,
          dueToday: 0,
          inProgress: 0,
          done: 0,
        });
      }
      const workload = byUser.get(userId)!;
      workload.total += 1;
      if (task.acceptance.status === AcceptanceStatus.Pending) workload.pending += 1;
      if (task.statusType === TaskStatusType.Done) {
        workload.done += 1;
      } else {
        workload.inProgress += 1;
        if (task.dueDate) {
          const dueDate = new Date(task.dueDate);
          if (dueDate < todayStart) workload.overdue += 1;
          if (dueDate >= todayStart && dueDate <= todayEnd) workload.dueToday += 1;
        }
      }
    }
    // Vai trò trong workspace (để giao diện tô màu theo vai trò)
    const roles = new Map(
      (
        await this.members
          .find({
            workspaceId: new Types.ObjectId(actor.workspaceId),
            userId: { $in: [...byUser.keys()].map((id) => new Types.ObjectId(id)) },
          })
          .select('userId role')
          .lean()
          .exec()
      ).map((member) => [member.userId.toString(), member.role]),
    );
    return [...byUser.values()]
      .map((item) => ({ ...item, role: roles.get(item.userId) ?? null }))
      .sort((a, b) => b.overdue - a.overdue || b.inProgress - a.inProgress);
  }

  async get(actor: Actor, taskId: string) {
    const task = await this.findTask(actor, taskId);
    const project = await this.projectForTask(actor, task);
    this.policy.assertCan(
      actor,
      Action.TasksRead,
      this.projectsService.resource(project),
    );
    return task;
  }

  async update(actor: Actor, taskId: string, dto: UpdateTaskDto) {
    const task = await this.findTask(actor, taskId);
    const project = await this.projectForTask(actor, task);
    this.policy.assertCan(
      actor,
      Action.TasksUpdate,
      this.resource(task, project),
    );
    await this.projectCycles.assertTaskCycleActive(
      actor.workspaceId,
      task.projectId,
      task.cycleId,
    );
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const userIds = [
      ...(dto.ownerId ? [dto.ownerId] : []),
      ...(dto.collaboratorIds ?? []),
      ...(dto.reviewerId ? [dto.reviewerId] : []),
    ];
    this.assertReviewerNotOwner(
      dto.reviewerId === undefined ? task.reviewerId?.toString() : dto.reviewerId,
      dto.ownerId ?? task.ownerId.toString(),
    );
    if (userIds.length) {
      await this.assertWorkspaceUsers(actor, userIds);
      this.assertProjectUsers(project, userIds);
    }

    const changes: Record<string, unknown> = { ...dto };
    const taskType = dto.taskType ?? task.taskType;
    if (
      taskType === TaskType.Publication &&
      (dto.airAt === null || !(dto.airAt ?? task.airAt))
    ) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    if (taskType === TaskType.Normal && dto.airAt) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    if (taskType === TaskType.Publication && !(dto.contentType ?? task.contentType)) {
      throw new BadRequestException(ErrorCode.TaskContentTypeRequired);
    }
    const nextDueDate = dto.dueDate === null
      ? undefined
      : dto.dueDate ?? task.dueDate;
    const nextAirAt = taskType === TaskType.Publication
      ? dto.airAt ?? task.airAt
      : undefined;
    await this.projectCycles.assertTaskDatesWithinCycle(
      actor.workspaceId,
      task.projectId,
      task.cycleId,
      { dueDate: nextDueDate, airAt: nextAirAt },
    );
    const unset: Record<string, 1> = {};
    if (dto.dueDate === null) {
      delete changes.dueDate;
      unset.dueDate = 1;
    }
    if (taskType === TaskType.Normal) {
      // Công việc thường: không có giờ air / loại nội dung / xác nhận air
      delete changes.airAt;
      delete changes.contentType;
      Object.assign(unset, { airAt: 1, contentType: 1, airedAt: 1, airedBy: 1 });
    } else if (dto.contentType === null) {
      delete changes.contentType;
    }
    if (dto.clientId) changes.clientId = new Types.ObjectId(dto.clientId);
    if (dto.reviewerId === null) {
      delete changes.reviewerId;
      unset.reviewerId = 1;
    } else if (dto.reviewerId) {
      changes.reviewerId = new Types.ObjectId(dto.reviewerId);
    }
    if (dto.ownerId) {
      const nextOwnerId = new Types.ObjectId(dto.ownerId);
      if (!nextOwnerId.equals(task.ownerId)) {
        changes.ownerId = nextOwnerId;
        changes.acceptance = { status: AcceptanceStatus.Pending };
        changes.assignedAt = new Date();
      }
    }
    if (dto.collaboratorIds) {
      changes.collaboratorIds = dto.collaboratorIds.map(
        (id) => new Types.ObjectId(id),
      );
    }

    // Sửa deadline trong form → vẫn ghi vào lịch sử deadline
    // So theo NGÀY (giờ VN): form gửi lại cùng ngày nhưng khác giờ không tính là đổi hạn
    const dueDateChanged =
      (dto.dueDate instanceof Date && (!task.dueDate || dayKey(dto.dueDate) !== dayKey(task.dueDate))) ||
      (dto.dueDate === null && Boolean(task.dueDate));
    if (dueDateChanged && this.openDueDateRequest(task)) {
      throw new ConflictException(ErrorCode.TaskReschedulePending);
    }
    // Task của chính mình đã tiếp nhận: không tự sửa deadline (tránh tự xoá trễ hạn), phải xin dời
    if (dueDateChanged && task.ownerId.toString() === actor.userId && task.acceptance.status === AcceptanceStatus.Accepted) {
      throw new ForbiddenException(ErrorCode.OwnTaskDueDateLocked);
    }
    if (
      dueDateChanged &&
      task.acceptance.status !== AcceptanceStatus.Declined &&
      this.needsSupervisor(actor, project, task, new Date())
    ) {
      throw new ForbiddenException(ErrorCode.TaskRescheduleNeedsSupervisor);
    }
    const updated = await this.tasks
      .findOneAndUpdate(
        { _id: task._id, workspaceId: task.workspaceId, archived: { $ne: true } },
        {
          $set: changes,
          ...(Object.keys(unset).length ? { $unset: unset } : {}),
          // Xoá hạn không ghi lịch sử (lịch sử cần hạn mới)
          ...(dueDateChanged && dto.dueDate instanceof Date
            ? {
                $push: {
                  dueDateHistory: {
                    previousDueDate: task.dueDate,
                    newDueDate: dto.dueDate,
                    reason: '',
                    requestedBy: new Types.ObjectId(actor.userId),
                    requestedAt: new Date(),
                    source: DueDateChangeSource.Edit,
                    status: DueDateChangeStatus.Approved,
                    reviewedBy: new Types.ObjectId(actor.userId),
                    reviewedAt: new Date(),
                  },
                },
              }
            : {}),
        },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    const changedFields = Object.keys(dto);
    if (changes.acceptance) changedFields.push('acceptance');
    await this.log(actor, updated, 'task.updated', {
      fields: changedFields,
      before: Object.fromEntries(
        changedFields.map((field) => [field, task.get(field)]),
      ),
      after: Object.fromEntries(
        changedFields.map((field) => [field, updated.get(field)]),
      ),
    });
    // Đổi người duyệt khi task đang chờ duyệt → báo người duyệt mới
    if (
      dto.reviewerId &&
      updated.statusType === TaskStatusType.InternalReview &&
      dto.reviewerId !== task.reviewerId?.toString()
    ) {
      await this.notifications.createForUsers(
        actor,
        [updated.reviewerId!],
        { taskId: updated._id, projectId: updated.projectId },
        'task.review_requested',
        'Có bài cần duyệt',
        `Task "${updated.title}" đang chờ bạn duyệt nội bộ.`,
      );
    }
    return updated;
  }

  async archive(actor: Actor, taskId: string) {
    const task = await this.findTask(actor, taskId);
    const project = await this.projectForTask(actor, task);
    this.policy.assertCan(
      actor,
      Action.TasksArchive,
      this.resource(task, project),
    );
    await this.projectCycles.assertTaskCycleActive(
      actor.workspaceId,
      task.projectId,
      task.cycleId,
    );
    const updated = await this.tasks
      .findOneAndUpdate(
        { _id: task._id, workspaceId: task.workspaceId, archived: { $ne: true } },
        { $set: { archived: true } },
        { new: true },
      )
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    await this.log(actor, updated, 'task.archived', {});
    return updated;
  }

  async accept(actor: Actor, taskId: string) {
    return this.applyWorkflowAction(
      actor,
      taskId,
      Action.TasksAccept,
      (task) => this.workflow.accept(task),
      'task.accepted',
    );
  }

  async decline(actor: Actor, taskId: string, reason: string) {
    return this.applyWorkflowAction(
      actor,
      taskId,
      Action.TasksDecline,
      (task) => this.workflow.decline(task, reason),
      'task.declined',
      { reason },
    );
  }

  /**
   * Dời deadline.
   * - Người thực hiện: gửi YÊU CẦU kèm lý do (bắt buộc) → chờ duyệt, deadline chưa đổi.
   *   accept=true khi đang chờ tiếp nhận → nhận việc ngay + gửi yêu cầu dời.
   * - Leader/Admin: đổi ngay. Riêng task ĐÃ QUÁ HẠN ở dự án có người giám sát (và người dời không phải giám sát)
   *   → chờ người giám sát xác nhận mới đổi (tránh xoá trễ hạn KPI). Task bị báo bận → đổi ngay + giao lại.
   * Hạn mới phải nằm trong đợt; muốn quá ngày nghiệm thu thì xin gia hạn đợt.
   */
  async reschedule(actor: Actor, taskId: string, dto: RescheduleTaskDto) {
    const task = await this.findTask(actor, taskId);
    const project = await this.projectForTask(actor, task);
    this.policy.assertCan(actor, Action.TasksReschedule, this.resource(task, project));
    await this.projectCycles.assertTaskCycleActive(actor.workspaceId, task.projectId, task.cycleId);
    if (task.statusType === TaskStatusType.Done) {
      throw new ConflictException(ErrorCode.InvalidTaskTransition);
    }
    // Mỗi lúc chỉ 1 yêu cầu đang xử lý: xong mới đổi tiếp
    if (this.openDueDateRequest(task)) {
      throw new ConflictException(ErrorCode.TaskReschedulePending);
    }
    const isOwner = task.ownerId.toString() === actor.userId;
    const isManager = this.isManager(actor, project);
    // Chỉ Leader/Admin dời hạn task của NGƯỜI KHÁC mới có hiệu lực ngay; task của chính mình luôn phải xin
    const decidesDirectly = isManager && !isOwner;
    const reason = dto.reason?.trim() ?? '';
    if (!decidesDirectly && !reason) {
      throw new BadRequestException(ErrorCode.ValidationFailed, 'Vui lòng nhập lý do dời deadline.');
    }
    if (task.dueDate && task.dueDate.getTime() === dto.dueDate.getTime()) {
      throw new BadRequestException(ErrorCode.ValidationFailed, 'Deadline mới trùng deadline hiện tại.');
    }
    await this.projectCycles.assertTaskDatesWithinCycle(
      actor.workspaceId,
      task.projectId,
      task.cycleId,
      { dueDate: dto.dueDate },
    );

    const now = new Date();
    const acceptance = task.acceptance.status;
    const acceptNow = Boolean(dto.accept) && isOwner && acceptance === AcceptanceStatus.Pending;
    if (dto.accept && !acceptNow) {
      throw new ConflictException(ErrorCode.InvalidTaskTransition);
    }
    // Người thực hiện chỉ xin dời khi đã nhận việc (hoặc nhận kèm xin dời)
    if (!decidesDirectly && !acceptNow && acceptance !== AcceptanceStatus.Accepted) {
      throw new ConflictException(ErrorCode.InvalidTaskTransition);
    }

    const declined = acceptance === AcceptanceStatus.Declined;
    // Leader dời hạn task quá hạn (chưa báo bận) ở dự án có giám sát → chờ giám sát xác nhận
    const awaitSupervisor = decidesDirectly && !declined && this.needsSupervisor(actor, project, task, now);
    const applyNow = decidesDirectly && !awaitSupervisor;
    const reassigned = applyNow && !isOwner && declined;

    const set: Record<string, unknown> = {};
    if (acceptNow) Object.assign(set, this.workflow.accept(task, now));
    if (applyNow) set.dueDate = dto.dueDate;
    // Leader dời hạn cho task bị báo bận → giao lại cho người cũ (chờ tiếp nhận)
    if (reassigned) set.acceptance = { status: AcceptanceStatus.Pending };

    const actorId = new Types.ObjectId(actor.userId);
    const entry = {
      previousDueDate: task.dueDate,
      newDueDate: dto.dueDate,
      reason,
      requestedBy: actorId,
      requestedAt: now,
      source: acceptNow ? DueDateChangeSource.AcceptWithNewDate : DueDateChangeSource.Reschedule,
      status: applyNow
        ? DueDateChangeStatus.Approved
        : awaitSupervisor
          ? DueDateChangeStatus.LeaderApproved
          : DueDateChangeStatus.Pending,
      ...(applyNow ? { reviewedBy: actorId, reviewedAt: now } : {}),
      ...(awaitSupervisor ? { leaderReviewedBy: actorId, leaderReviewedAt: now } : {}),
    };

    const updated = await this.tasks
      .findOneAndUpdate(
        { _id: task._id, workspaceId: task.workspaceId, archived: { $ne: true } },
        { ...(Object.keys(set).length ? { $set: set } : {}), $push: { dueDateHistory: entry } },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    if (acceptNow) await this.log(actor, updated, 'task.accepted', { withDueDateRequest: true });
    const logData = {
      previousDueDate: task.dueDate ?? null,
      newDueDate: dto.dueDate,
      reason,
      byOwner: isOwner,
      accepted: acceptNow,
      reassigned,
      overdue: isPastDue(task.dueDate, now),
    };
    if (awaitSupervisor) {
      await this.log(actor, updated, 'task.reschedule_needs_supervisor', { ...logData, requestedBy: actor.userId });
    } else {
      await this.log(actor, updated, applyNow ? 'task.rescheduled' : 'task.reschedule_requested', logData);
    }
    return updated;
  }

  /**
   * Duyệt / từ chối yêu cầu dời deadline.
   * - Leader (không phải giám sát) duyệt khi task đã quá hạn và dự án có giám sát → chuyển "chờ giám sát xác nhận".
   * - Người giám sát: ra kết quả cuối ở bất kỳ bước nào. Leader từ chối → kết thúc luôn.
   */
  async reviewReschedule(actor: Actor, taskId: string, requestId: string, dto: ReviewRescheduleDto) {
    const task = await this.findTask(actor, taskId);
    const project = await this.projectForTask(actor, task);
    this.policy.assertCan(actor, Action.TasksRescheduleReview, this.resource(task, project));
    await this.projectCycles.assertTaskCycleActive(actor.workspaceId, task.projectId, task.cycleId);
    const request = this.openDueDateRequest(task);
    if (!request || request._id.toString() !== requestId) {
      throw new ConflictException(ErrorCode.InvalidTaskTransition);
    }
    const now = new Date();
    // Không ai duyệt yêu cầu của chính mình, hay yêu cầu trên task mình phụ trách
    if (request.requestedBy.toString() === actor.userId || task.ownerId.toString() === actor.userId) {
      throw new ForbiddenException(ErrorCode.RescheduleSelfReview);
    }
    const canConfirm = this.canConfirmFinal(actor, project, task);
    // Đã qua bước Leader: chỉ người xác nhận cuối (giám sát, hoặc Admin khác khi giám sát chính là người phụ trách)
    if (request.status === DueDateChangeStatus.LeaderApproved && !canConfirm) {
      throw new ForbiddenException(ErrorCode.TaskRescheduleNeedsSupervisor);
    }
    const toSupervisor = dto.approved && this.needsSupervisor(actor, project, task, now);
    if (dto.approved && !toSupervisor) {
      await this.projectCycles.assertTaskDatesWithinCycle(
        actor.workspaceId,
        task.projectId,
        task.cycleId,
        { dueDate: request.newDueDate },
      );
    }
    const note = dto.note?.trim() ?? '';
    const actorId = new Types.ObjectId(actor.userId);
    const set: Record<string, unknown> = toSupervisor
      ? {
          'dueDateHistory.$.status': DueDateChangeStatus.LeaderApproved,
          'dueDateHistory.$.leaderReviewedBy': actorId,
          'dueDateHistory.$.leaderReviewedAt': now,
          'dueDateHistory.$.leaderReviewNote': note,
        }
      : {
          'dueDateHistory.$.status': dto.approved ? DueDateChangeStatus.Approved : DueDateChangeStatus.Rejected,
          'dueDateHistory.$.reviewedBy': actorId,
          'dueDateHistory.$.reviewedAt': now,
          'dueDateHistory.$.reviewNote': note,
          ...(dto.approved ? { 'dueDateHistory.$.previousDueDate': task.dueDate, dueDate: request.newDueDate } : {}),
        };
    const updated = await this.tasks
      .findOneAndUpdate(
        {
          _id: task._id,
          workspaceId: task.workspaceId,
          archived: { $ne: true },
          dueDateHistory: { $elemMatch: { _id: request._id, status: request.status } },
        },
        { $set: set },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new ConflictException(ErrorCode.InvalidTaskTransition);
    const logData = {
      approved: dto.approved,
      note,
      previousDueDate: task.dueDate ?? null,
      newDueDate: request.newDueDate,
      requestedBy: request.requestedBy.toString(),
      reason: request.reason,
    };
    await this.log(actor, updated, toSupervisor ? 'task.reschedule_needs_supervisor' : 'task.reschedule_reviewed', logData);
    return updated;
  }

  /**
   * Xác nhận bài lịch lên bài đã air (chỉ bài đã air mới tính KPI đợt).
   * Người thực hiện hoặc Leader/Admin; task phải là lịch lên bài và đã Hoàn thành (khách đã duyệt).
   */
  async markAired(actor: Actor, taskId: string, dto: MarkAiredDto) {
    const task = await this.findTask(actor, taskId);
    const project = await this.projectForTask(actor, task);
    this.policy.assertCan(actor, Action.TasksMarkAired, this.resource(task, project));
    await this.projectCycles.assertTaskCycleActive(actor.workspaceId, task.projectId, task.cycleId);
    if (task.taskType !== TaskType.Publication || (dto.aired && task.statusType !== TaskStatusType.Done)) {
      throw new ConflictException(ErrorCode.TaskNotAirable);
    }
    const url = dto.url?.trim() ?? '';
    if (url && !/^https?:\/\//i.test(url)) {
      throw new BadRequestException(ErrorCode.ValidationFailed, 'Link bài đăng phải bắt đầu bằng http(s)://');
    }
    const update: UpdateQuery<Task> = dto.aired
      ? { $set: { airedAt: new Date(), airedBy: new Types.ObjectId(actor.userId), airedUrl: url } }
      : { $unset: { airedAt: 1, airedBy: 1 }, $set: { airedUrl: '' } };
    const updated = await this.tasks
      .findOneAndUpdate({ _id: task._id, workspaceId: task.workspaceId, archived: { $ne: true } }, update, { new: true, runValidators: true })
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    await this.log(actor, updated, dto.aired ? 'task.aired' : 'task.unaired', {
      contentType: task.contentType,
      ...(url ? { url } : {}),
    });
    return updated;
  }

  /** Trả về chỉnh sửa (nội bộ hoặc khách) bắt buộc có góp ý để người làm biết cần sửa gì */
  private assertReviewNote(dto: ReviewTaskDto) {
    dto.note = dto.note?.trim() ?? '';
    if (dto.result === TaskReviewResult.RevisionRequired && !dto.note) {
      throw new BadRequestException(ErrorCode.ReviewNoteRequired);
    }
  }

  /** Yêu cầu dời deadline đang xử lý (chờ Leader hoặc chờ giám sát) */
  private openDueDateRequest(task: TaskDocument) {
    return (task.dueDateHistory ?? []).find((item) => OPEN_DUE_DATE_STATUSES.includes(item.status)) as
      | (DueDateChange & { _id: Types.ObjectId })
      | undefined;
  }

  private isSupervisor(actor: Actor, project: ProjectDocument) {
    return (project.supervisorIds ?? []).some((id) => id.toString() === actor.userId);
  }

  /**
   * Ai xác nhận cuối khi task quá hạn: người giám sát (trừ chính người phụ trách task);
   * nếu người giám sát duy nhất lại là người phụ trách → Admin khác; dự án không có giám sát → không cần.
   */
  private finalConfirmer(project: ProjectDocument, task: TaskDocument): 'none' | 'supervisor' | 'admin' {
    const supervisors = project.supervisorIds ?? [];
    if (!supervisors.length) return 'none';
    return supervisors.some((id) => !id.equals(task.ownerId)) ? 'supervisor' : 'admin';
  }

  /** Người thao tác có được xác nhận cuối không (không bao giờ là người phụ trách task) */
  private canConfirmFinal(actor: Actor, project: ProjectDocument, task: TaskDocument) {
    if (task.ownerId.toString() === actor.userId) return false;
    const mode = this.finalConfirmer(project, task);
    if (mode === 'supervisor') return this.isSupervisor(actor, project);
    if (mode === 'admin') return actor.role === WorkspaceRole.Admin;
    return true;
  }

  /** Cần thêm bước xác nhận cuối: task đã quá hạn, dự án có giám sát, người thao tác không phải người xác nhận cuối */
  private needsSupervisor(actor: Actor, project: ProjectDocument, task: TaskDocument, now: Date) {
    return this.finalConfirmer(project, task) !== 'none' && !this.canConfirmFinal(actor, project, task) && isPastDue(task.dueDate, now);
  }

  /** Admin hoặc Leader của dự án */
  private isManager(actor: Actor, project: ProjectDocument) {
    return (
      actor.role === WorkspaceRole.Admin ||
      project.leaderIds.some((id) => id.toString() === actor.userId)
    );
  }

  async submit(actor: Actor, taskId: string, note = '') {
    return this.applyWorkflowAction(
      actor,
      taskId,
      Action.TasksSubmit,
      (task) => {
        const now = new Date();
        // Mỗi lần nộp = 1 vòng duyệt mới, giữ lại ghi chú của từng vòng
        return {
          ...this.workflow.submit(task, note.trim(), now),
          submissionHistory: [{ by: actor.userId, note: note.trim(), at: now }],
        };
      },
      'task.submitted',
      { note: note.trim() },
    );
  }

  async review(actor: Actor, taskId: string, dto: ReviewTaskDto) {
    this.assertReviewNote(dto);
    return this.applyWorkflowAction(
      actor,
      taskId,
      Action.TasksReview,
      (task) =>
        this.workflow.review(task, actor.userId, dto.result, dto.note),
      'task.reviewed',
      { result: dto.result, note: dto.note ?? '' },
    );
  }

  async clientReview(actor: Actor, taskId: string, dto: ReviewTaskDto) {
    this.assertReviewNote(dto);
    return this.applyWorkflowAction(
      actor,
      taskId,
      Action.TasksClientReview,
      (task) =>
        this.workflow.clientReview(task, actor.userId, dto.result, dto.note),
      'task.client_reviewed',
      { result: dto.result, note: dto.note ?? '' },
    );
  }

  async move(actor: Actor, taskId: string, dto: MoveTaskDto) {
    const task = await this.findTask(actor, taskId);
    const project = await this.projectForTask(actor, task);
    const isProjectLeader = project.leaderIds.some(
      (leaderId) => leaderId.toString() === actor.userId,
    );
    if (
      isWorkspaceStaffRole(actor.role) &&
      !isProjectLeader &&
      STAFF_LOCKED_STATUSES.includes(dto.statusType)
    ) {
      throw new ForbiddenException(ErrorCode.TaskColumnLocked);
    }
    this.policy.assertCan(actor, Action.TasksMove, {
      ...this.resource(task, project),
      statusType: dto.statusType,
    });
    await this.projectCycles.assertTaskCycleActive(
      actor.workspaceId,
      task.projectId,
      task.cycleId,
    );

    const position = await this.positionForMove(actor, task, dto);
    const statusChanged = task.statusType !== dto.statusType;
    const now = new Date();
    const update: UpdateQuery<Task> = {
      $set: {
        statusType: dto.statusType,
        position,
        ...(statusChanged ? { statusChangedAt: now } : {}),
        ...(dto.statusType === TaskStatusType.Done
          ? { completedAt: now }
          : {}),
        // Lần đầu sang Duyệt nội bộ trở đi = bàn giao (tính đúng/trễ hạn)
        ...(!task.deliveredAt && DELIVERED_STATUSES.includes(dto.statusType)
          ? { deliveredAt: now }
          : {}),
      },
      ...(dto.statusType !== TaskStatusType.Done ? { $unset: { completedAt: 1 } } : {}),
    };
    const updated = await this.tasks
      .findOneAndUpdate(
        { _id: task._id, workspaceId: task.workspaceId, archived: { $ne: true } },
        update,
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    await this.log(actor, updated, 'task.moved', {
      fromStatusType: task.statusType,
      toStatusType: dto.statusType,
      fromPosition: task.position,
      toPosition: position,
      fromCompletedAt: task.completedAt,
      toCompletedAt: updated.completedAt,
    });
    return updated;
  }

  private async applyWorkflowAction(
    actor: Actor,
    taskId: string,
    action: Action,
    transition: (task: TaskDocument) => ReturnType<TaskWorkflowService['accept']>,
    activityType: string,
    activityData: Record<string, unknown> = {},
  ) {
    const task = await this.findTask(actor, taskId);
    const project = await this.projectForTask(actor, task);
    this.policy.assertCan(
      actor,
      action,
      this.resource(task, project),
    );
    await this.projectCycles.assertTaskCycleActive(
      actor.workspaceId,
      task.projectId,
      task.cycleId,
    );
    const changes = transition(task);
    const { reviewHistory, submissionHistory, ...setChanges } = changes;
    const update: UpdateQuery<Task> = { $set: setChanges };
    if (reviewHistory?.length) {
      const entry = reviewHistory[0];
      const review: TaskReview = {
        ...entry,
        by: new Types.ObjectId(entry.by),
      };
      update.$push = { reviewHistory: { $each: [review] } };
    }
    if (submissionHistory?.length) {
      update.$push = {
        ...(update.$push ?? {}),
        submissionHistory: { $each: submissionHistory.map((entry) => ({ ...entry, by: new Types.ObjectId(entry.by) })) },
      };
    }
    const updated = await this.tasks
      .findOneAndUpdate(
        { _id: task._id, workspaceId: task.workspaceId, archived: { $ne: true } },
        update,
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    await this.log(actor, updated, activityType, activityData);
    return updated;
  }

  private async findTask(actor: Actor, taskId: string): Promise<TaskDocument> {
    if (!Types.ObjectId.isValid(taskId)) {
      throw new NotFoundException(ErrorCode.NotFound);
    }
    const task = await this.tasks
      .findOne({
        _id: new Types.ObjectId(taskId),
        workspaceId: new Types.ObjectId(actor.workspaceId),
        archived: { $ne: true },
      })
      .exec();
    if (!task) throw new NotFoundException(ErrorCode.NotFound);
    return task;
  }

  /** Task trước phải tồn tại, cùng workspace và cùng dự án (cho phép khác đợt, đã lưu trữ thì không) */
  private async assertPreviousTask(
    actor: Actor,
    projectId: Types.ObjectId,
    previousTaskId: string,
  ): Promise<Types.ObjectId> {
    const id = new Types.ObjectId(previousTaskId);
    const exists = await this.tasks.exists({
      _id: id,
      workspaceId: new Types.ObjectId(actor.workspaceId),
      projectId,
      archived: { $ne: true },
    });
    if (!exists) throw new BadRequestException(ErrorCode.ValidationFailed);
    return id;
  }

  /**
   * Soạn thông báo cụ thể theo loại thay đổi: ghi rõ tên task, trạng thái cũ → mới, kết quả duyệt, góp ý, lý do.
   * Tên dự án / người thực hiện được giao diện hiện thêm từ projectId / actorId.
   */
  private async notifyForActivity(actor: Actor, task: TaskDocument, type: string, data: Record<string, unknown>) {
    const name = `"${task.title}"`;
    const note = typeof data.note === 'string' && data.note.trim() ? data.note.trim() : '';
    const approved = data.result === TaskReviewResult.Approved;
    const label = (status: unknown) => TASK_STATUS_LABELS[status as TaskStatusType] ?? String(status ?? '');
    const send = (recipients: Types.ObjectId[], kind: string, title: string, body: string, zaloTask?: ZaloTaskInfo) => {
      const resource = { taskId: task._id, projectId: task.projectId };
      return zaloTask
        ? this.notifications.createForUsers(actor, recipients, resource, kind, title, body, zaloTask)
        : this.notifications.createForUsers(actor, recipients, resource, kind, title, body);
    };
    const assignHint = 'Mở task để Tiếp nhận hoặc Báo bận (kèm lý do).';
    // Đọc dự án 1 lần cho mỗi thông báo
    let projectPromise: ReturnType<ProjectsService['findActive']> | undefined;
    const project = () => (projectPromise ??= this.projectsService.findActive(actor, task.projectId.toString()));
    const leaders = async () => (await project()).leaderIds;
    /** Người giám sát dự án (Admin được gán) – nhận mọi thông báo về deadline */
    const supervisors = async () => (await project()).supervisorIds ?? [];
    /** Leader + người giám sát + người giao việc (cho báo bận / xin dời) */
    const deadlineManagers = async () => {
      const current = await project();
      return [...current.leaderIds, ...(current.supervisorIds ?? []), ...(task.createdBy ? [task.createdBy] : [])];
    };
    /** Người duyệt được: bỏ người phụ trách task + người thao tác; không còn ai → mọi Admin khác */
    const approversOrAdmins = async (ids: Types.ObjectId[]) => {
      const others = ids.filter((id) => !id.equals(task.ownerId) && id.toString() !== actor.userId);
      if (others.length) return others;
      const admins = await this.members
        .find({ workspaceId: task.workspaceId, role: WorkspaceRole.Admin, active: true })
        .select('userId')
        .lean()
        .exec();
      return admins.map((member) => member.userId as Types.ObjectId).filter((id) => !id.equals(task.ownerId));
    };
    const dueRange = () =>
      `${data.previousDueDate ? this.formatDate(new Date(data.previousDueDate as string)) : 'chưa có'} → ${this.formatDate(new Date(data.newDueDate as string))}`;

    this.notifyProjectGroup(task, type, data, actor.userId);

    // Task vào cột Duyệt nội bộ (nộp duyệt hoặc kéo vào) → báo người duyệt
    if (
      type === 'task.submitted' ||
      (type === 'task.moved' && data.toStatusType === TaskStatusType.InternalReview && data.fromStatusType !== TaskStatusType.InternalReview)
    ) {
      return send(
        await this.reviewRecipients(actor, task),
        'task.review_requested',
        'Có bài cần duyệt',
        `${name} đã được nộp và đang chờ bạn duyệt nội bộ.${note ? ` Ghi chú: ${note}` : ''}`,
      );
    }

    switch (type) {
      case 'task.created':
        return send(
          [task.ownerId],
          type,
          'Bạn được giao task mới',
          `${name}${task.dueDate ? ` – hạn ${this.formatDate(task.dueDate)}` : ''}. Mở task để tiếp nhận hoặc báo bận.`,
          this.zaloTaskInfo(task, actor.userId, assignHint),
        );
      case 'task.updated':
        // Đổi người phụ trách → báo người mới
        // `acceptance` chỉ có trong danh sách khi người phụ trách thực sự đổi
        if (Array.isArray(data.fields) && data.fields.includes('acceptance')) {
          return send(
            [task.ownerId],
            'task.created',
            'Bạn được giao task mới',
            `${name} vừa được chuyển cho bạn. Mở task để tiếp nhận hoặc báo bận.`,
            this.zaloTaskInfo(task, actor.userId, assignHint),
          );
        }
        return;
      case 'task.aired':
        // Báo Leader để theo dõi KPI đợt (không báo chính Leader bấm)
        return send(
          await leaders(),
          type,
          `Bài đã air · ${CONTENT_TYPE_LABELS[data.contentType as ContentType] ?? 'Nội dung'}`,
          `${name} đã được xác nhận air.${typeof data.url === 'string' ? ` Link: ${data.url}` : ''}`,
        );
      case 'task.accepted':
        if (data.withDueDateRequest) return; // đã có thông báo xin dời deadline
        return send(await leaders(), type, 'Task đã được tiếp nhận', `${name} đã được người phụ trách tiếp nhận và bắt đầu thực hiện.`);
      case 'task.declined':
        return send(
          await deadlineManagers(),
          type,
          'Task bị báo bận – cần dời deadline hoặc giao lại',
          `${name}${typeof data.reason === 'string' && data.reason ? ` – lý do: ${data.reason}` : ''}. Mở task để dời deadline hoặc đổi người phụ trách.`,
        );
      case 'task.reschedule_requested': {
        const from = data.previousDueDate ? this.formatDate(new Date(data.previousDueDate as string)) : 'chưa có';
        const to = this.formatDate(new Date(data.newDueDate as string));
        return send(
          await approversOrAdmins(await deadlineManagers()),
          type,
          data.accepted ? 'Nhận task & xin dời deadline – cần duyệt' : 'Xin dời deadline – cần duyệt',
          `${name}: ${from} → ${to} – lý do: ${String(data.reason ?? '')}. Duyệt thì không tính trễ hạn.`,
        );
      }
      case 'task.reschedule_needs_supervisor': {
        const why = typeof data.reason === 'string' && data.reason ? ` – lý do: ${data.reason}` : '';
        const leaderNote = typeof data.note === 'string' && data.note ? ` Ghi chú Leader: ${data.note}` : '';
        const requesterId = new Types.ObjectId(data.requestedBy as string);
        await send(
          await approversOrAdmins(await supervisors()),
          type,
          'Cần người giám sát xác nhận dời deadline',
          `${name} đã quá hạn: ${dueRange()}${why}. Leader đã duyệt; chưa xác nhận thì vẫn tính trễ.${leaderNote}`,
        );
        // Báo người xin (nếu không phải chính Leader dời)
        return send(
          [requesterId],
          type,
          'Leader đã duyệt – chờ người giám sát xác nhận',
          `${name}: ${dueRange()}. Deadline chỉ đổi sau khi người giám sát xác nhận.`,
        );
      }
      case 'task.reschedule_reviewed': {
        const to = this.formatDate(new Date(data.newDueDate as string));
        const why = typeof data.note === 'string' && data.note ? ` Ghi chú: ${data.note}` : '';
        const requesterId = new Types.ObjectId(data.requestedBy as string);
        // Người xin + người thực hiện (khi Leader dời hạn thay)
        const involved = requesterId.equals(task.ownerId) ? [task.ownerId] : [requesterId, task.ownerId];
        await send(
          involved,
          type,
          data.approved ? 'Đã duyệt dời deadline' : 'Không duyệt dời deadline',
          data.approved
            ? `${name}: deadline mới ${to}.${why}`
            : `${name}: giữ deadline ${task.dueDate ? this.formatDate(task.dueDate) : 'cũ'}; nộp sau hạn sẽ tính trễ.${why}`,
        );
        // Leader + người giám sát nắm kết quả (không gửi trùng cho người đã nhận ở trên)
        return send(
          [...(await leaders()), ...(await supervisors())].filter((id) => !involved.some((other) => other.equals(id))),
          type,
          data.approved ? 'Yêu cầu dời deadline đã được duyệt' : 'Yêu cầu dời deadline bị từ chối',
          `${name}: ${dueRange()}${data.approved ? ' – không tính trễ.' : ' – giữ hạn cũ.'}${why}`,
        );
      }
      case 'task.rescheduled': {
        const from = data.previousDueDate ? this.formatDate(new Date(data.previousDueDate as string)) : 'chưa có';
        const to = this.formatDate(new Date(data.newDueDate as string));
        const why = typeof data.reason === 'string' && data.reason ? ` – lý do: ${data.reason}` : '';
        if (data.byOwner) {
          // Leader/Admin dời hạn task của chính mình → báo Leader khác, người giám sát, người giao việc
          return send(
            await deadlineManagers(),
            type,
            data.accepted ? 'Nhận task kèm dời deadline' : 'Người thực hiện dời deadline',
            `${name}: ${from} → ${to}${why}`,
          );
        }
        await send(
          [task.ownerId],
          type,
          data.reassigned ? 'Deadline đã dời – vui lòng tiếp nhận lại' : 'Deadline được dời',
          `${name}: ${from} → ${to}${why}`,
        );
        // Người giám sát nắm việc Leader/Admin dời hạn
        return send(
          (await supervisors()).filter((id) => !id.equals(task.ownerId)),
          type,
          data.reassigned ? 'Deadline đã dời & giao lại' : 'Deadline đã được dời',
          `${name}: ${from} → ${to}${why}`,
        );
      }
      case 'task.reviewed':
        return approved
          ? send([task.ownerId, ...task.collaboratorIds], type, 'Bài đã được duyệt nội bộ', `${name} đạt, chuyển sang Khách duyệt.${note ? ` Ghi chú: ${note}` : ''}`)
          : send([task.ownerId, ...task.collaboratorIds], type, 'Bài bị trả về chỉnh sửa', `${name} – góp ý: ${note || 'xem chi tiết trong task'}`);
      case 'task.client_reviewed':
        return approved
          ? send([task.ownerId, ...task.collaboratorIds], type, 'Khách đã duyệt bài', `${name} đã được khách duyệt và hoàn thành.${note ? ` Ghi chú: ${note}` : ''}`)
          : send([task.ownerId, ...task.collaboratorIds], type, 'Khách yêu cầu chỉnh sửa', `${name} – ý kiến khách: ${note || 'xem chi tiết trong task'}`);
      case 'task.moved':
        if (data.fromStatusType === data.toStatusType) return; // chỉ đổi thứ tự trong cột
        return send([task.ownerId], type, 'Task chuyển trạng thái', `${name}: ${label(data.fromStatusType)} → ${label(data.toStatusType)}`);
      default:
        return;
    }
  }

  /**
   * Nhóm Zalo của dự án: chỉ tin không nhạy cảm (việc mới, bài đã air, khách duyệt).
   * Báo bận / dời deadline / KPI cá nhân KHÔNG gửi vào nhóm.
   */
  private notifyProjectGroup(task: TaskDocument, type: string, data: Record<string, unknown>, actorId?: string) {
    if (!this.zalo) return;
    const name = `"${task.title}"`;
    const text =
      type === 'task.created'
        ? `🆕 Việc mới: ${name}`
        : type === 'task.aired'
          ? `📢 Đã air: ${name}${typeof data.url === 'string' ? `\n${data.url}` : ''}`
          : type === 'task.client_reviewed' && data.result === TaskReviewResult.Approved
            ? `✅ Khách đã duyệt: ${name}`
            : '';
    if (!text) return;
    // Việc mới: kèm người phụ trách, hạn/giờ air, loại nội dung
    const detail = type === 'task.created' ? this.zaloTaskInfo(task, actorId) : undefined;
    this.zalo.notifyProjectGroup(task.workspaceId, task.projectId, text, { taskId: task._id }, detail);
  }

  /** Thông tin task cho tin Zalo dạng thẻ chi tiết */
  private zaloTaskInfo(task: TaskDocument, actorId?: string, hint?: string): ZaloTaskInfo {
    return {
      title: task.title,
      projectId: task.projectId,
      ownerId: task.ownerId,
      taskType: task.taskType,
      contentType: task.contentType,
      dueDate: task.dueDate,
      airAt: task.airAt,
      description: task.description,
      actorId,
      hint,
    };
  }

  private formatDate(date: Date) {
    return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
  }

  /** Người duyệt không được là chính người làm */
  private assertReviewerNotOwner(reviewerId: string | null | undefined, ownerId: string) {
    if (reviewerId && reviewerId === ownerId) {
      throw new BadRequestException(ErrorCode.ValidationFailed, 'Người duyệt phải khác người phụ trách.');
    }
  }

  /** Người nhận thông báo "cần duyệt": người duyệt của task, không có thì Leader dự án */
  private async reviewRecipients(actor: Actor, task: TaskDocument): Promise<Types.ObjectId[]> {
    if (task.reviewerId) return [task.reviewerId];
    const project = await this.projectsService.findActive(actor, task.projectId.toString());
    return project.leaderIds;
  }

  private resource(task: TaskDocument, project: ProjectDocument) {
    return {
      workspaceId: task.workspaceId.toString(),
      ownerId: task.ownerId.toString(),
      ...(task.reviewerId ? { reviewerId: task.reviewerId.toString() } : {}),
      projectLeaderIds: project.leaderIds.map((id) => id.toString()),
    };
  }

  private async projectForTask(actor: Actor, task: TaskDocument) {
    return this.projectsService.findActive(actor, task.projectId.toString());
  }

  private assertProjectUsers(project: ProjectDocument, userIds: string[]) {
    // Người phụ trách / duyệt / phối hợp: Leader, thành viên hoặc người giám sát của dự án
    const projectUserIds = new Set([
      ...project.leaderIds.map((id) => id.toString()),
      ...project.memberIds.map((id) => id.toString()),
      ...(project.supervisorIds ?? []).map((id) => id.toString()),
    ]);
    if (userIds.some((id) => !projectUserIds.has(id))) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
  }

  private async assertWorkspaceUsers(actor: Actor, userIds: string[]) {
    const uniqueIds = [...new Set(userIds)];
    const count = await this.members.countDocuments({
      workspaceId: new Types.ObjectId(actor.workspaceId),
      userId: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) },
      active: true,
      // Admin (VD người giám sát, Admin làm Leader) được giao/duyệt; tài khoản khách hàng thì không
      role: { $ne: WorkspaceRole.Client },
    });
    if (count !== uniqueIds.length) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
  }

  private async nextPosition(
    workspaceId: string,
    projectId: Types.ObjectId,
    statusType: TaskStatusType,
  ): Promise<string> {
    const last = await this.tasks
      .findOne({
        workspaceId,
        projectId,
        statusType,
        archived: { $ne: true },
      })
      .sort({ position: -1 })
      .select('position')
      .lean()
      .exec();
    const { generateKeyBetween } = await import('fractional-indexing');
    return generateKeyBetween(last?.position ?? null, null);
  }

  private async positionForMove(
    actor: Actor,
    task: TaskDocument,
    dto: MoveTaskDto,
  ): Promise<string> {
    if (
      dto.afterTaskId &&
      dto.afterTaskId === dto.beforeTaskId
    ) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const filter: FilterQuery<Task> = {
      workspaceId: new Types.ObjectId(actor.workspaceId),
      projectId: task.projectId,
      statusType: dto.statusType,
      archived: { $ne: true },
      _id: { $ne: task._id },
    };
    const findNeighbor = async (id: string) => {
      const neighbor = await this.tasks
        .findOne({ ...filter, _id: new Types.ObjectId(id) })
        .select('position')
        .lean()
        .exec();
      if (!neighbor) throw new NotFoundException(ErrorCode.NotFound);
      return neighbor;
    };

    let after = dto.afterTaskId
      ? await findNeighbor(dto.afterTaskId)
      : undefined;
    let before = dto.beforeTaskId
      ? await findNeighbor(dto.beforeTaskId)
      : undefined;

    if (after && before && after.position >= before.position) {
      throw new BadRequestException(ErrorCode.InvalidTaskTransition);
    }
    if (!after && !before) {
      const last = await this.tasks
        .findOne(filter)
        .sort({ position: -1 })
        .select('position')
        .lean()
        .exec();
      after = last ?? undefined;
    } else if (after && !before) {
      before =
        (await this.tasks
          .findOne({ ...filter, position: { $gt: after.position } })
          .sort({ position: 1 })
          .select('position')
          .lean()
          .exec()) ?? undefined;
    } else if (!after && before) {
      after =
        (await this.tasks
          .findOne({ ...filter, position: { $lt: before.position } })
          .sort({ position: -1 })
          .select('position')
          .lean()
          .exec()) ?? undefined;
    }
    const { generateKeyBetween } = await import('fractional-indexing');
    return generateKeyBetween(
      after?.position ?? null,
      before?.position ?? null,
    );
  }

  private async log(
    actor: Actor,
    task: TaskDocument,
    type: string,
    data: Record<string, unknown>,
  ) {
    await this.activities.create({
      workspaceId: task.workspaceId,
      ...(task.clientId ? { clientId: task.clientId } : {}),
      projectId: task.projectId,
      taskId: task._id,
      actorId: new Types.ObjectId(actor.userId),
      type,
      data,
    });
    await this.notifyForActivity(actor, task, type, data);
  }
}
