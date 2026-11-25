import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Action, ErrorCode, TaskType, WorkspaceRole } from '@qcc/shared';
import { FilterQuery, Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { Member } from '../members/schemas/member.schema';
import { ProjectsService } from '../projects/projects.service';
import { User } from '../users/schemas/user.schema';
import { CalendarQueryDto } from './dto/calendar-query.dto';
import { Task } from './schemas/task.schema';

/** Khoảng tối đa 1 lần tải (lưới tháng có thể lấn sang tháng trước/sau) */
const MAX_RANGE_DAYS = 62;

/**
 * Lịch tổng mọi dự án đang hoạt động: hạn công việc (dueDate) + giờ air (lịch lên bài).
 * Chỉ Admin xem; kèm tên dự án/người phụ trách để giao diện không phải gọi thêm.
 */
@Injectable()
export class TaskCalendarService {
  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Member.name) private readonly members: Model<Member>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly policy: PolicyService,
    private readonly projectsService: ProjectsService,
  ) {}

  async list(actor: Actor, query: CalendarQueryDto) {
    // Chỉ Admin (Action.CalendarRead)
    this.policy.assertCan(actor, Action.CalendarRead, { workspaceId: actor.workspaceId });
    const span = (query.to.getTime() - query.from.getTime()) / 86_400_000;
    if (span < 0 || span > MAX_RANGE_DAYS) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const projects = await this.projectsService.list(actor);
    const projectIds = projects
      .map((project) => project._id)
      .filter((id) => !query.projectId || id.toString() === query.projectId);
    if (!projectIds.length) return [];

    const workspaceId = new Types.ObjectId(actor.workspaceId);
    const range = { $gte: query.from, $lte: query.to };
    const filter: FilterQuery<Task> = {
      workspaceId,
      projectId: { $in: projectIds },
      archived: { $ne: true },
      $or: [{ dueDate: range }, { taskType: TaskType.Publication, airAt: range }],
      ...(query.ownerId ? { ownerId: new Types.ObjectId(query.ownerId) } : {}),
    };
    const tasks = await this.tasks
      .find(filter)
      .select('projectId cycleId title ownerId statusType taskType dueDate airAt acceptance revisionCount statusChangedAt dueDateHistory')
      .sort({ dueDate: 1, airAt: 1 })
      .lean()
      .exec();

    const ownerIds = [...new Set(tasks.map((task) => task.ownerId.toString()))].map((id) => new Types.ObjectId(id));
    const [users, members] = await Promise.all([
      this.users.find({ _id: { $in: ownerIds } }).select('name').lean().exec(),
      this.members.find({ workspaceId, userId: { $in: ownerIds } }).select('userId role').lean().exec(),
    ]);
    const nameOf = new Map(users.map((user) => [user._id.toString(), user.name]));
    const roleOf = new Map(members.map((member) => [member.userId.toString(), member.role as WorkspaceRole]));
    const projectName = new Map(projects.map((project) => [project._id.toString(), project.name]));

    return tasks.map((task) => ({
      ...task,
      projectName: projectName.get(task.projectId.toString()) ?? '',
      ownerName: nameOf.get(task.ownerId.toString()) ?? 'Không rõ',
      ownerRole: roleOf.get(task.ownerId.toString()) ?? null,
    }));
  }
}
