import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  AcceptanceStatus,
  Action,
  CycleDelayStatus,
  CycleKpiStatus,
  DueDateChangeStatus,
  InboxItemKind,
  ProjectCycleStatus,
  TaskStatusType,
  WorkspaceRole,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { ProjectCycle } from '../projects/schemas/project-cycle.schema';
import { Project } from '../projects/schemas/project.schema';
import { Task } from '../tasks/schemas/task.schema';
import { User } from '../users/schemas/user.schema';

export interface InboxItem {
  kind: InboxItemKind;
  projectId: string;
  projectName: string;
  /** Có với việc liên quan task */
  taskId?: string;
  cycleId?: string;
  title: string;
  /** Người gửi / người phụ trách */
  fromUserId?: string;
  fromName?: string;
  note?: string;
  dueDate?: Date;
  newDueDate?: Date;
  /** Thời điểm phát sinh (sắp xếp cũ nhất lên đầu) */
  at: Date;
}

/**
 * "Cần bạn xử lý": gom mọi việc đang chờ chính người dùng quyết định, theo vai trò trong từng dự án
 * (người duyệt, Leader, người giám sát, Admin). Chỉ dự án đang hoạt động.
 */
@Injectable()
export class InboxService {
  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Project.name) private readonly projects: Model<Project>,
    @InjectModel(ProjectCycle.name) private readonly cycles: Model<ProjectCycle>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly policy: PolicyService,
  ) {}

  async list(actor: Actor): Promise<InboxItem[]> {
    this.policy.assertCan(actor, Action.TasksRead, { workspaceId: actor.workspaceId });
    const me = actor.userId;
    const workspaceId = new Types.ObjectId(actor.workspaceId);
    const isAdmin = actor.role === WorkspaceRole.Admin;
    const projects = await this.projects.find({ workspaceId, archived: false }).lean().exec();
    const has = (ids: Types.ObjectId[] | undefined) => (ids ?? []).some((id) => id.toString() === me);
    const byId = new Map(projects.map((project) => [project._id.toString(), project]));
    const isLeader = (projectId: Types.ObjectId) => has(byId.get(projectId.toString())?.leaderIds);
    const isSupervisor = (projectId: Types.ObjectId) => has(byId.get(projectId.toString())?.supervisorIds);
    // Chỉ những dự án mình có vai trò xử lý (Leader / giám sát) hoặc có task mình là người duyệt
    // Admin cũng xem các dự án để nhận yêu cầu dời hạn khi không còn ai khác duyệt (VD người giám sát duy nhất là người xin)
    const managed = projects.filter((project) => isAdmin || has(project.leaderIds) || has(project.supervisorIds)).map((project) => project._id);
    const others = (ids: Types.ObjectId[] | undefined, ownerId: Types.ObjectId, requesterId: Types.ObjectId) =>
      (ids ?? []).filter((id) => !id.equals(ownerId) && !id.equals(requesterId));
    const projectIds = projects.map((project) => project._id);

    const activeCycles = await this.cycles
      .find({ workspaceId, projectId: { $in: projectIds }, status: ProjectCycleStatus.Active })
      .select('_id projectId name delayRequests')
      .lean()
      .exec();
    const activeCycleIds = activeCycles.map((cycle) => cycle._id);

    const [tasks, kpiCycles] = await Promise.all([
      this.tasks
        .find({
          workspaceId,
          archived: { $ne: true },
          cycleId: { $in: activeCycleIds },
          $or: [
            { statusType: TaskStatusType.InternalReview, $or: [{ reviewerId: new Types.ObjectId(me) }, { projectId: { $in: managed } }] },
            { projectId: { $in: managed }, 'dueDateHistory.status': { $in: [DueDateChangeStatus.Pending, DueDateChangeStatus.LeaderApproved] } },
            { projectId: { $in: managed }, 'acceptance.status': AcceptanceStatus.Declined, statusType: { $ne: TaskStatusType.Done } },
          ],
        })
        .select('projectId cycleId title ownerId reviewerId statusType statusChangedAt dueDate acceptance dueDateHistory submissionNote')
        .lean()
        .exec(),
      this.cycles
        .find({ workspaceId, projectId: { $in: managed }, status: ProjectCycleStatus.Accepted, 'kpiResult.status': CycleKpiStatus.AwaitingConfirm })
        .select('_id projectId name kpiResult acceptedAt')
        .lean()
        .exec(),
    ]);

    const items: InboxItem[] = [];
    const base = (projectId: Types.ObjectId) => ({ projectId: projectId.toString(), projectName: byId.get(projectId.toString())?.name ?? '' });

    for (const task of tasks) {
      const ref = { ...base(task.projectId), taskId: task._id.toString(), cycleId: task.cycleId?.toString(), title: task.title, dueDate: task.dueDate };
      // Bài chờ duyệt: người duyệt của task; không có người duyệt → Leader dự án (không tự duyệt bài của mình)
      if (
        task.statusType === TaskStatusType.InternalReview &&
        task.ownerId.toString() !== me &&
        (task.reviewerId ? task.reviewerId.toString() === me : isLeader(task.projectId))
      ) {
        items.push({ ...ref, kind: InboxItemKind.Review, fromUserId: task.ownerId.toString(), note: task.submissionNote, at: task.statusChangedAt ?? new Date() });
      }
      const request = (task.dueDateHistory ?? []).find((item) => [DueDateChangeStatus.Pending, DueDateChangeStatus.LeaderApproved].includes(item.status));
      // Không ai duyệt yêu cầu của chính mình / trên task mình phụ trách
      if (request && request.requestedBy.toString() !== me && task.ownerId.toString() !== me) {
        const waitingSupervisor = request.status === DueDateChangeStatus.LeaderApproved;
        const project = byId.get(task.projectId.toString());
        const deciders = waitingSupervisor
          ? others(project?.supervisorIds, task.ownerId, request.requestedBy)
          : others([...(project?.leaderIds ?? []), ...(project?.supervisorIds ?? [])], task.ownerId, request.requestedBy);
        // Có người duyệt hợp lệ → chỉ họ thấy; không còn ai → mọi Admin
        const mine = deciders.length ? deciders.some((id) => id.toString() === me) : isAdmin;
        if (mine) {
          items.push({
            ...ref,
            kind: waitingSupervisor ? InboxItemKind.RescheduleSupervisor : InboxItemKind.Reschedule,
            fromUserId: request.requestedBy.toString(),
            note: request.reason,
            newDueDate: request.newDueDate,
            at: request.leaderReviewedAt ?? request.requestedAt,
          });
        }
      }
      if (task.acceptance?.status === AcceptanceStatus.Declined && (isLeader(task.projectId) || isSupervisor(task.projectId))) {
        items.push({ ...ref, kind: InboxItemKind.Declined, fromUserId: task.ownerId.toString(), note: task.acceptance.reason, at: task.acceptance.at ?? new Date() });
      }
    }

    for (const cycle of kpiCycles) {
      if (!isSupervisor(cycle.projectId)) continue;
      const summary = (cycle.kpiResult?.items ?? []).map((item) => `${item.aired}/${item.target} ${item.contentType}`).join(', ');
      items.push({ ...base(cycle.projectId), kind: InboxItemKind.KpiConfirm, cycleId: cycle._id.toString(), title: `Chốt KPI đợt "${cycle.name}"`, note: summary, at: cycle.acceptedAt ?? new Date() });
    }

    // Xin gia hạn đợt: Admin duyệt – người giám sát dự án, dự án không có giám sát thì mọi Admin
    if (isAdmin) {
      for (const cycle of activeCycles) {
        const project = byId.get(cycle.projectId.toString());
        if (!project || !(has(project.supervisorIds) || !(project.supervisorIds ?? []).length)) continue;
        for (const request of cycle.delayRequests.filter((item) => item.status === CycleDelayStatus.Pending)) {
          items.push({
            ...base(cycle.projectId),
            kind: InboxItemKind.CycleDelay,
            cycleId: cycle._id.toString(),
            title: `Xin gia hạn đợt "${cycle.name}"`,
            fromUserId: request.requestedBy.toString(),
            note: request.reason,
            at: request.requestedAt,
          });
        }
      }
    }

    // Tên người gửi
    const userIds = [...new Set(items.map((item) => item.fromUserId).filter((id): id is string => Boolean(id)))];
    const names = new Map(
      (await this.users.find({ _id: { $in: userIds.map((id) => new Types.ObjectId(id)) } }).select('name').lean().exec()).map((user) => [user._id.toString(), user.name]),
    );
    return items
      .map((item) => ({ ...item, ...(item.fromUserId ? { fromName: names.get(item.fromUserId) ?? 'Không rõ' } : {}) }))
      .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  }
}
