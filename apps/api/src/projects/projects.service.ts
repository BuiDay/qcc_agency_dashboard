import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Action, ErrorCode, ProjectRole, WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { Member } from '../members/schemas/member.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { AddProjectMembersDto } from './dto/add-project-members.dto';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { Project, ProjectDocument } from './schemas/project.schema';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectModel(Project.name) private readonly projects: Model<Project>,
    @InjectModel(Member.name) private readonly members: Model<Member>,
    private readonly policy: PolicyService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(actor: Actor, dto: CreateProjectDto) {
    this.policy.assertCan(actor, Action.ProjectsCreate, {
      workspaceId: actor.workspaceId,
    });
    const leaderIds = this.uniqueIds(dto.leaderIds);
    const supervisorIds = this.uniqueIds(dto.supervisorIds ?? []);
    const userIds = [...leaderIds, ...(dto.memberIds ?? [])];
    await this.assertWorkspaceMembers(actor, userIds);
    await this.assertWorkspaceAdmins(actor, supervisorIds);
    const project = await this.projects.create({
      workspaceId: new Types.ObjectId(actor.workspaceId),
      name: dto.name,
      serviceType: dto.serviceType,
      leaderIds: this.uniqueObjectIds(leaderIds),
      supervisorIds: this.uniqueObjectIds(supervisorIds),
      memberIds: this.uniqueObjectIds((dto.memberIds ?? []).filter((id) => !leaderIds.includes(id))),
    });
    await this.notifyProjectUsers(
      actor,
      [...project.leaderIds, ...project.memberIds, ...project.supervisorIds],
      project._id,
      'project.member_added',
      'Bạn được thêm vào dự án',
      `Bạn đã được phân công vào dự án "${project.name}".`,
    );
    return project;
  }

  async list(actor: Actor, includeArchived = false) {
    this.policy.assertCan(actor, Action.ProjectsRead, {
      workspaceId: actor.workspaceId,
    });
    return this.projects
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        ...(includeArchived ? {} : { archived: false }),
      })
      .sort({ name: 1 })
      .lean()
      .exec();
  }

  async get(actor: Actor, projectId: string) {
    const project = await this.findActive(actor, projectId);
    this.policy.assertCan(actor, Action.ProjectsRead, this.resource(project));
    return project;
  }

  async team(actor: Actor, projectId: string) {
    const project = await this.findActive(actor, projectId);
    this.policy.assertCan(actor, Action.ProjectsRead, this.resource(project));
    // Mọi người trong dự án: Leader, thành viên, người giám sát (Admin được gán)
    const leaders = new Set(project.leaderIds.map((id) => id.toString()));
    const supervisors = new Set((project.supervisorIds ?? []).map((id) => id.toString()));
    const projectRole = (userId: string) =>
      leaders.has(userId) ? ProjectRole.Leader : supervisors.has(userId) && !project.memberIds.some((id) => id.toString() === userId) ? ProjectRole.Supervisor : ProjectRole.Member;
    const assignedIds = [
      ...project.leaderIds,
      ...project.memberIds,
      ...(project.supervisorIds ?? []),
    ];
    if (!assignedIds.length) return [];

    const members = await this.members
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        userId: { $in: assignedIds },
      })
      .populate<{
        userId: {
          _id: Types.ObjectId;
          name: string;
          avatar?: string;
        };
      }>('userId', 'name avatar')
      .lean()
      .exec();

    return members
      .filter((member) => member.userId && typeof member.userId === 'object')
      .map((member) => ({
        userId: member.userId._id.toString(),
        name: member.userId.name,
        ...(member.userId.avatar ? { avatar: member.userId.avatar } : {}),
        role: member.role,
        projectRole: projectRole(member.userId._id.toString()),
        active: member.active,
      }))
      // Leader → thành viên → người giám sát, trong nhóm xếp theo tên
      .sort((a, b) => {
        const order = [ProjectRole.Leader, ProjectRole.Member, ProjectRole.Supervisor];
        return order.indexOf(a.projectRole) - order.indexOf(b.projectRole) || a.name.localeCompare(b.name, 'vi');
      });
  }

  async update(actor: Actor, projectId: string, dto: UpdateProjectDto) {
    const project = await this.findActive(actor, projectId);
    this.policy.assertCan(actor, Action.ProjectsUpdate, this.resource(project));
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const leaderIds = dto.leaderIds
      ? this.uniqueIds(dto.leaderIds)
      : undefined;
    const supervisorIds = dto.supervisorIds
      ? this.uniqueIds(dto.supervisorIds)
      : undefined;
    if (leaderIds) {
      await this.assertWorkspaceMembers(actor, leaderIds);
    }
    if (supervisorIds) {
      await this.assertWorkspaceAdmins(actor, supervisorIds);
    }

    const update: Record<string, unknown> = {
      ...dto,
      ...(leaderIds
        ? {
            leaderIds: this.uniqueObjectIds(leaderIds),
            memberIds: project.memberIds.filter(
              (id) => !leaderIds.includes(id.toString()),
            ),
          }
        : {}),
      ...(supervisorIds
          ? { supervisorIds: this.uniqueObjectIds(supervisorIds) }
          : {}),
    };
    const updated = await this.projects
      .findOneAndUpdate(
        {
          _id: project._id,
          workspaceId: new Types.ObjectId(actor.workspaceId),
          archived: false,
        },
        { $set: update },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    await this.notifyProjectUsers(
      actor,
      [...updated.leaderIds, ...updated.memberIds, ...updated.supervisorIds],
      updated._id,
      'project.updated',
      'Dự án đã được cập nhật',
      `Thông tin dự án "${updated.name}" vừa được thay đổi.`,
    );
    return updated;
  }

  async archive(actor: Actor, projectId: string) {
    const project = await this.findActive(actor, projectId);
    this.policy.assertCan(actor, Action.ProjectsArchive, this.resource(project));
    const archived = await this.projects
      .findOneAndUpdate(
        {
          _id: project._id,
          workspaceId: new Types.ObjectId(actor.workspaceId),
          archived: false,
        },
        { $set: { archived: true } },
        { new: true },
      )
      .exec();
    if (!archived) throw new NotFoundException(ErrorCode.NotFound);
    return archived;
  }

  async restore(actor: Actor, projectId: string) {
    this.policy.assertCan(actor, Action.ProjectsRestore, {
      workspaceId: actor.workspaceId,
    });
    if (!Types.ObjectId.isValid(projectId)) {
      throw new NotFoundException(ErrorCode.NotFound);
    }
    const restored = await this.projects
      .findOneAndUpdate(
        {
          _id: new Types.ObjectId(projectId),
          workspaceId: new Types.ObjectId(actor.workspaceId),
          archived: true,
        },
        { $set: { archived: false } },
        { new: true },
      )
      .exec();
    if (!restored) throw new NotFoundException(ErrorCode.NotFound);
    return restored;
  }

  async addMembers(
    actor: Actor,
    projectId: string,
    dto: AddProjectMembersDto,
  ) {
    const project = await this.findActive(actor, projectId);
    this.policy.assertCan(
      actor,
      Action.ProjectsManageMembers,
      this.resource(project),
    );
    await this.assertWorkspaceMembers(actor, dto.memberIds);
    const leaders = new Set(project.leaderIds.map((id) => id.toString()));
    if (dto.memberIds.some((id) => leaders.has(id))) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const memberIds = this.uniqueObjectIds(dto.memberIds);
    const updated = await this.projects
      .findOneAndUpdate(
        {
          _id: project._id,
          workspaceId: new Types.ObjectId(actor.workspaceId),
          archived: false,
        },
        { $addToSet: { memberIds: { $each: memberIds } } },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    const previouslyAssigned = new Set([
      ...project.leaderIds,
      ...project.memberIds,
    ].map((id) => id.toString()));
    const newlyAdded = dto.memberIds
      .filter((id) => !previouslyAssigned.has(id))
      .map((id) => new Types.ObjectId(id));
    await this.notifyProjectUsers(
      actor,
      newlyAdded,
      updated._id,
      'project.member_added',
      'Bạn được thêm vào dự án',
      `Bạn đã được thêm vào dự án "${updated.name}".`,
    );
    return updated;
  }

  async availableMembers(actor: Actor, projectId: string) {
    const project = await this.findActive(actor, projectId);
    this.policy.assertCan(
      actor,
      Action.ProjectsManageMembers,
      this.resource(project),
    );
    const assignedIds = [
      ...project.leaderIds,
      ...project.memberIds,
    ].map((id) => id.toString());
    return this.members
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        active: true,
        role: { $nin: [WorkspaceRole.Admin, WorkspaceRole.Client] },
        userId: { $nin: assignedIds.map((id) => new Types.ObjectId(id)) },
      })
      .populate('userId', 'name email')
      .lean()
      .exec();
  }

  async findActive(actor: Actor, projectId: string): Promise<ProjectDocument> {
    if (!Types.ObjectId.isValid(projectId)) {
      throw new NotFoundException(ErrorCode.NotFound);
    }
    const project = await this.projects
      .findOne({
        _id: new Types.ObjectId(projectId),
        workspaceId: new Types.ObjectId(actor.workspaceId),
        archived: false,
      })
      .exec();
    if (!project) throw new NotFoundException(ErrorCode.NotFound);
    return project;
  }

  resource(project: ProjectDocument) {
    return {
      workspaceId: project.workspaceId.toString(),
      projectLeaderIds: project.leaderIds.map((id) => id.toString()),
    };
  }

  private async assertWorkspaceMembers(actor: Actor, userIds: string[]) {
    const uniqueIds = [...new Set(userIds)];
    if (!uniqueIds.length) return;
    const validIds = uniqueIds.filter((id) => Types.ObjectId.isValid(id));
    if (validIds.length !== uniqueIds.length) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const count = await this.members.countDocuments({
      workspaceId: new Types.ObjectId(actor.workspaceId),
      userId: { $in: validIds.map((id) => new Types.ObjectId(id)) },
      active: true,
      role: { $nin: [WorkspaceRole.Admin, WorkspaceRole.Client] },
    });
    if (count !== validIds.length) {
      throw new BadRequestException(
        ErrorCode.ValidationFailed,
        'Một số thành viên không thuộc workspace hoặc không còn hoạt động.',
      );
    }
  }

  private async assertWorkspaceAdmins(actor: Actor, userIds: string[]) {
    const uniqueIds = [...new Set(userIds)];
    if (!uniqueIds.length) return;
    const validIds = uniqueIds.filter((id) => Types.ObjectId.isValid(id));
    if (validIds.length !== uniqueIds.length) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const count = await this.members.countDocuments({
      workspaceId: new Types.ObjectId(actor.workspaceId),
      userId: { $in: validIds.map((id) => new Types.ObjectId(id)) },
      active: true,
      role: WorkspaceRole.Admin,
    });
    if (count !== validIds.length) {
      throw new BadRequestException(
        ErrorCode.ValidationFailed,
        'Người giám sát phải là Admin đang hoạt động trong workspace.',
      );
    }
  }

  private uniqueObjectIds(ids: string[]) {
    return [...new Set(ids)].map((id) => new Types.ObjectId(id));
  }

  private uniqueIds(ids: string[]) {
    return [...new Set(ids)];
  }

  private notifyProjectUsers(
    actor: Actor,
    userIds: Types.ObjectId[],
    projectId: Types.ObjectId,
    type: string,
    title: string,
    body: string,
  ) {
    return this.notifications.createForUsers(
      actor,
      userIds,
      { projectId },
      type,
      title,
      body,
    );
  }
}
