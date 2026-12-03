import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  AcceptanceStatus,
  DueDateChangeSource,
  DueDateChangeStatus,
  ErrorCode,
  WorkspaceRole,
  isWorkspaceStaffRole,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { dayKey } from '../common/utils/day-key';
import { Member } from '../members/schemas/member.schema';
import { ProjectsService } from '../projects/projects.service';
import { Activity } from './schemas/activity.schema';
import { Task } from './schemas/task.schema';


export interface KpiLateTask {
  taskId: string;
  projectId: string;
  title: string;
  dueDate: Date;
  deliveredAt?: Date;
}

export interface KpiRow {
  userId: string;
  name: string;
  role: WorkspaceRole | null;
  /** Task có deadline trong tháng */
  assigned: number;
  /** Bàn giao (nộp duyệt lần đầu) đúng hoặc trước deadline */
  onTime: number;
  /** Bàn giao sau deadline – tính trễ */
  late: number;
  /** Chưa bàn giao và đã qua deadline – đang trễ, tính trễ */
  lateOpen: number;
  /** Chưa bàn giao, chưa tới hạn */
  notDue: number;
  /** Số lần xin dời được duyệt (lý do chính đáng – không tính trễ) */
  excused: number;
  /** Số lần xin dời bị từ chối */
  rejected: number;
  /** Số lần báo bận trong tháng */
  declined: number;
  /** Tỷ lệ đúng hạn (%) trên các task đã đánh giá được; null nếu chưa có */
  onTimeRate: number | null;
  lateTasks: KpiLateTask[];
}

/**
 * KPI đúng hạn theo người (tháng). Quy tắc:
 * - Mốc tính = deadline HIỆN TẠI của task (chỉ đổi khi yêu cầu dời được duyệt xong; task đã quá hạn ở dự án có giám sát
 *   thì cần người giám sát xác nhận) → dời có lý do được duyệt không tính trễ; đang chờ xác nhận vẫn tính trễ.
 * - Task bị báo bận (chưa nhận) không tính trễ.
 * - Mốc bàn giao = lần nộp duyệt đầu tiên (deliveredAt), không phụ thuộc thời gian chờ khách.
 * - Báo bận: đếm riêng, không tính trễ.
 */
@Injectable()
export class TaskKpiService {
  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Activity.name) private readonly activities: Model<Activity>,
    @InjectModel(Member.name) private readonly members: Model<Member>,
    private readonly projectsService: ProjectsService,
  ) {}

  async monthly(actor: Actor, month?: string): Promise<{ month: string; rows: KpiRow[] }> {
    if (actor.role !== WorkspaceRole.Admin && !isWorkspaceStaffRole(actor.role)) {
      throw new ForbiddenException(ErrorCode.Forbidden);
    }
    const monthKey = month ?? dayKey(new Date()).slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
      throw new BadRequestException(ErrorCode.ValidationFailed);
    }
    const [year, monthIndex] = monthKey.split('-').map(Number);
    const start = new Date(`${monthKey}-01T00:00:00+07:00`);
    const nextMonth = monthIndex === 12 ? `${year + 1}-01` : `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const end = new Date(`${nextMonth}-01T00:00:00+07:00`);

    // Admin: mọi dự án; Leader: dự án mình phụ trách; người khác: không xem
    const projects = await this.projectsService.list(actor);
    const projectIds = (
      actor.role === WorkspaceRole.Admin
        ? projects
        : projects.filter((project) => project.leaderIds.some((id) => id.toString() === actor.userId))
    ).map((project) => project._id);
    if (!projectIds.length) return { month: monthKey, rows: [] };

    const workspaceId = new Types.ObjectId(actor.workspaceId);
    const [tasks, declines] = await Promise.all([
      this.tasks
        .find({ workspaceId, projectId: { $in: projectIds }, archived: { $ne: true }, dueDate: { $gte: start, $lt: end } })
        .select('ownerId projectId title dueDate deliveredAt dueDateHistory acceptance')
        .populate('ownerId', 'name')
        .lean()
        .exec(),
      this.activities
        .find({ workspaceId, projectId: { $in: projectIds }, type: 'task.declined', createdAt: { $gte: start, $lt: end } })
        .select('actorId')
        .lean()
        .exec(),
    ]);

    const today = dayKey(new Date());
    const rows = new Map<string, KpiRow>();
    const row = (userId: string, name = 'Không rõ') => {
      if (!rows.has(userId)) {
        rows.set(userId, {
          userId, name, role: null, assigned: 0, onTime: 0, late: 0, lateOpen: 0, notDue: 0,
          excused: 0, rejected: 0, declined: 0, onTimeRate: null, lateTasks: [],
        });
      }
      return rows.get(userId)!;
    };

    for (const task of tasks) {
      const owner = task.ownerId as unknown as { _id: Types.ObjectId; name?: string } | Types.ObjectId;
      const ownerId = owner instanceof Types.ObjectId ? owner.toString() : owner._id.toString();
      const item = row(ownerId, owner instanceof Types.ObjectId ? undefined : owner.name);
      const due = dayKey(task.dueDate!);
      item.assigned += 1;
      const lateTask = { taskId: task._id.toString(), projectId: task.projectId.toString(), title: task.title, dueDate: task.dueDate! };
      if (task.deliveredAt) {
        if (dayKey(task.deliveredAt) <= due) item.onTime += 1;
        else {
          item.late += 1;
          item.lateTasks.push({ ...lateTask, deliveredAt: task.deliveredAt });
        }
      } else if (task.acceptance?.status === AcceptanceStatus.Declined) {
        // Báo bận (chưa nhận việc): không tính trễ, đã đếm ở "Báo bận"
        item.notDue += 1;
      } else if (today > due) {
        item.lateOpen += 1;
        item.lateTasks.push(lateTask);
      } else {
        item.notDue += 1;
      }
      // Chỉ đếm yêu cầu do chính người thực hiện gửi
      for (const change of task.dueDateHistory ?? []) {
        if (change.source === DueDateChangeSource.Edit || change.requestedBy?.toString() !== ownerId) continue;
        if (change.status === DueDateChangeStatus.Approved) item.excused += 1;
        if (change.status === DueDateChangeStatus.Rejected) item.rejected += 1;
      }
    }
    for (const decline of declines) row(decline.actorId.toString()).declined += 1;

    // Tên + vai trò (người chỉ có báo bận chưa có tên từ task)
    const members = await this.members
      .find({ workspaceId, userId: { $in: [...rows.keys()].map((id) => new Types.ObjectId(id)) } })
      .select('userId role')
      .populate('userId', 'name')
      .lean()
      .exec();
    for (const member of members) {
      const user = member.userId as unknown as { _id: Types.ObjectId; name?: string };
      const item = rows.get(user._id.toString());
      if (!item) continue;
      item.role = member.role;
      if (user.name) item.name = user.name;
    }

    const result = [...rows.values()].map((item) => {
      const evaluated = item.onTime + item.late + item.lateOpen;
      return { ...item, onTimeRate: evaluated ? Math.round((item.onTime / evaluated) * 100) : null };
    });
    result.sort((a, b) => (b.late + b.lateOpen) - (a.late + a.lateOpen) || a.name.localeCompare(b.name, 'vi'));
    return { month: monthKey, rows: result };
  }
}
