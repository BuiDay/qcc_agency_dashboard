import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron } from '@nestjs/schedule';
import { AcceptanceStatus, ProjectCycleStatus, TaskStatusType } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { dayKey } from '../common/utils/day-key';
import { NotificationsService } from '../notifications/notifications.service';
import { ProjectCycle } from '../projects/schemas/project-cycle.schema';
import { Project } from '../projects/schemas/project.schema';
import { Task } from '../tasks/schemas/task.schema';
import { User } from '../users/schemas/user.schema';
import { ZaloService } from '../zalo/zalo.service';
import { ReminderLog } from './reminder-log.schema';

const TZ = 'Asia/Ho_Chi_Minh';
const HOUR = 60 * 60 * 1000;
/** Chỉ nhắc trong giờ làm việc (giờ VN) */
const WORK_HOURS = { from: 8, to: 20 };

type OpenTask = Pick<Task, 'workspaceId' | 'projectId' | 'title' | 'ownerId' | 'statusType' | 'dueDate' | 'acceptance' | 'deliveredAt' | 'reviewerId' | 'assignedAt'> & {
  _id: Types.ObjectId;
  createdAt?: Date;
};

const vnHour = (now: Date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(now));
/** Ngày cách hôm nay n ngày (giờ VN) dạng YYYY-MM-DD */
const shiftedDayKey = (now: Date, days: number) => dayKey(new Date(now.getTime() + days * 24 * HOUR));
const formatDay = (date: Date) => new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, day: '2-digit', month: '2-digit' }).format(date);

/**
 * Nhắc việc tự động (giờ VN):
 * - 08:00 bản tin việc hôm nay qua Zalo (người đã kết nối)
 * - 16:00 task đến hạn ngày mai chưa nộp → người phụ trách
 * - 09:00 quá hạn 1 ngày → Leader; quá hạn 3 ngày → người giám sát
 * - mỗi 30 phút (8h–20h): giao 4h chưa tiếp nhận → nhắc người phụ trách; 24h → báo Leader
 * Mỗi mốc chỉ gửi 1 lần (ReminderLog). Thông báo đi qua NotificationsService → tự gửi thêm Zalo.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Project.name) private readonly projects: Model<Project>,
    @InjectModel(ProjectCycle.name) private readonly cycles: Model<ProjectCycle>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(ReminderLog.name) private readonly logs: Model<ReminderLog>,
    private readonly notifications: NotificationsService,
    private readonly zalo: ZaloService,
  ) {}

  // ---------- Lịch chạy ----------

  @Cron('0 8 * * *', { timeZone: TZ })
  morningDigestJob() {
    return this.safe('bản tin sáng', () => this.runMorningDigest(new Date()));
  }

  @Cron('0 16 * * *', { timeZone: TZ })
  dueSoonJob() {
    return this.safe('sắp đến hạn', () => this.runDueSoon(new Date()));
  }

  @Cron('0 9 * * *', { timeZone: TZ })
  overdueJob() {
    return this.safe('quá hạn', () => this.runOverdueEscalation(new Date()));
  }

  @Cron('*/30 * * * *', { timeZone: TZ })
  acceptanceJob() {
    return this.safe('chưa tiếp nhận', () => this.runAcceptanceReminders(new Date()));
  }

  // ---------- Xử lý ----------

  /** Bản tin sáng qua Zalo cho người đã kết nối: việc hôm nay, quá hạn, chờ tiếp nhận, chờ mình duyệt */
  async runMorningDigest(now: Date) {
    const tasks = await this.openTasks();
    const today = dayKey(now);
    const projectLeaders = await this.leadersByProject(tasks);
    const byWorkspace = new Map<string, OpenTask[]>();
    for (const task of tasks) byWorkspace.set(task.workspaceId.toString(), [...(byWorkspace.get(task.workspaceId.toString()) ?? []), task]);

    let sent = 0;
    for (const [workspace, list] of byWorkspace) {
      const workspaceId = new Types.ObjectId(workspace);
      const userIds = await this.zalo.linkedUserIds(workspaceId);
      if (!userIds.length) continue;
      const names = await this.namesOf(userIds);
      for (const userId of userIds) {
        const me = userId.toString();
        const mine = list.filter((task) => task.ownerId.toString() === me && task.acceptance?.status !== AcceptanceStatus.Declined);
        const undelivered = mine.filter((task) => !task.deliveredAt && task.dueDate);
        const dueToday = undelivered.filter((task) => dayKey(task.dueDate!) === today).length;
        const overdue = undelivered.filter((task) => dayKey(task.dueDate!) < today).length;
        const pending = mine.filter((task) => task.acceptance?.status === AcceptanceStatus.Pending).length;
        const toReview = list.filter(
          (task) =>
            task.statusType === TaskStatusType.InternalReview &&
            task.ownerId.toString() !== me &&
            (task.reviewerId ? task.reviewerId.toString() === me : projectLeaders.get(task.projectId.toString())?.includes(me)),
        ).length;
        if (!dueToday && !overdue && !pending && !toReview) continue;
        const lines = [
          dueToday ? `• ${dueToday} việc đến hạn hôm nay` : '',
          overdue ? `• ${overdue} việc QUÁ HẠN – xử lý trước hoặc xin dời deadline` : '',
          pending ? `• ${pending} việc chờ bạn tiếp nhận` : '',
          toReview ? `• ${toReview} bài chờ bạn duyệt` : '',
        ].filter(Boolean);
        const firstName = (names.get(me) ?? '').trim().split(/\s+/).at(-1) ?? '';
        await this.zalo.sendToUser(workspaceId, userId, `☀️ Chào ${firstName || 'bạn'}, hôm nay bạn có:\n${lines.join('\n')}`);
        sent += 1;
      }
    }
    return sent;
  }

  /** 16:00: task đến hạn ngày mai mà chưa nộp duyệt → nhắc người phụ trách (1 lần) */
  async runDueSoon(now: Date) {
    const tomorrow = shiftedDayKey(now, 1);
    const tasks = (await this.openTasks()).filter(
      (task) => task.dueDate && !task.deliveredAt && dayKey(task.dueDate) === tomorrow && task.acceptance?.status !== AcceptanceStatus.Declined,
    );
    let sent = 0;
    for (const task of tasks) {
      if (!(await this.once(`due_soon:${task._id}:${dayKey(task.dueDate!)}`))) continue;
      await this.notify(task, [task.ownerId], 'task.due_soon', 'Ngày mai đến hạn', `"${task.title}" đến hạn ngày mai (${formatDay(task.dueDate!)}). Chưa kịp thì xin dời deadline sớm.`);
      sent += 1;
    }
    return sent;
  }

  /** 09:00: quá hạn 1 ngày chưa nộp → Leader; quá hạn 3 ngày → người giám sát (mỗi mốc 1 lần) */
  async runOverdueEscalation(now: Date) {
    const oneDay = shiftedDayKey(now, -1);
    const threeDays = shiftedDayKey(now, -3);
    const tasks = (await this.openTasks()).filter((task) => task.dueDate && !task.deliveredAt && task.acceptance?.status !== AcceptanceStatus.Declined);
    const projects = await this.projectsOf(tasks);
    let sent = 0;
    for (const task of tasks) {
      const due = dayKey(task.dueDate!);
      const project = projects.get(task.projectId.toString());
      if (!project) continue;
      if (due === oneDay && (await this.once(`overdue1:${task._id}:${due}`))) {
        await this.notify(task, project.leaderIds, 'task.overdue_escalated', 'Task quá hạn 1 ngày', `"${task.title}" đã quá hạn (${formatDay(task.dueDate!)}) mà chưa nộp duyệt.`);
        sent += 1;
      }
      if (due === threeDays && project.supervisorIds?.length && (await this.once(`overdue3:${task._id}:${due}`))) {
        await this.notify(task, project.supervisorIds, 'task.overdue_escalated', 'Task quá hạn 3 ngày', `"${task.title}" đã quá hạn 3 ngày (${formatDay(task.dueDate!)}) mà chưa nộp duyệt.`);
        sent += 1;
      }
    }
    return sent;
  }

  /** Mỗi 30 phút (giờ làm việc): giao 4h chưa phản hồi → nhắc người phụ trách; 24h → báo Leader */
  async runAcceptanceReminders(now: Date) {
    const hour = vnHour(now);
    if (hour < WORK_HOURS.from || hour >= WORK_HOURS.to) return 0;
    const pending = (await this.openTasks()).filter((task) => task.acceptance?.status === AcceptanceStatus.Pending);
    const projects = await this.projectsOf(pending);
    let sent = 0;
    for (const task of pending) {
      const assignedAt = task.assignedAt ?? task.createdAt;
      if (!assignedAt) continue;
      const age = now.getTime() - assignedAt.getTime();
      const stamp = `${task._id}:${task.ownerId}:${assignedAt.getTime()}`;
      if (age >= 4 * HOUR && (await this.once(`accept4h:${stamp}`))) {
        await this.notify(task, [task.ownerId], 'task.acceptance_reminder', 'Nhắc: bạn chưa tiếp nhận task', `"${task.title}" đã giao hơn 4 giờ. Bấm "Tiếp nhận" hoặc "Báo bận" để Leader biết.`);
        sent += 1;
      }
      const project = projects.get(task.projectId.toString());
      if (age >= 24 * HOUR && project && (await this.once(`accept24h:${stamp}`))) {
        await this.notify(task, project.leaderIds, 'task.acceptance_overdue', 'Task chưa được tiếp nhận sau 24 giờ', `"${task.title}" đã giao 24 giờ mà người phụ trách chưa phản hồi – cân nhắc giao lại.`);
        sent += 1;
      }
    }
    return sent;
  }

  // ---------- Hỗ trợ ----------

  /** Task còn mở thuộc đợt đang chạy (đợt đã nghiệm thu không nhắc) */
  private async openTasks(): Promise<OpenTask[]> {
    const activeCycles = await this.cycles.find({ status: ProjectCycleStatus.Active }).select('_id').lean().exec();
    return this.tasks
      .find({ archived: { $ne: true }, statusType: { $ne: TaskStatusType.Done }, cycleId: { $in: activeCycles.map((cycle) => cycle._id) } })
      .select('workspaceId projectId title ownerId statusType dueDate acceptance deliveredAt reviewerId assignedAt createdAt')
      .lean()
      .exec() as unknown as Promise<OpenTask[]>;
  }

  private async projectsOf(tasks: OpenTask[]) {
    const ids = [...new Set(tasks.map((task) => task.projectId.toString()))].map((id) => new Types.ObjectId(id));
    const rows = ids.length ? await this.projects.find({ _id: { $in: ids }, archived: false }).select('leaderIds supervisorIds').lean().exec() : [];
    return new Map(rows.map((project) => [project._id.toString(), project]));
  }

  private async leadersByProject(tasks: OpenTask[]) {
    const projects = await this.projectsOf(tasks);
    return new Map([...projects].map(([id, project]) => [id, project.leaderIds.map((leader) => leader.toString())]));
  }

  private async namesOf(userIds: Types.ObjectId[]) {
    const rows = await this.users.find({ _id: { $in: userIds } }).select('name').lean().exec();
    return new Map(rows.map((user) => [user._id.toString(), user.name]));
  }

  /** Ghi nhận mốc nhắc; đã có → false (không gửi lại) */
  private async once(key: string): Promise<boolean> {
    try {
      await this.logs.create({ key });
      return true;
    } catch {
      return false;
    }
  }

  private notify(task: OpenTask, userIds: Types.ObjectId[], type: string, title: string, body: string) {
    return this.notifications.createSystem(task.workspaceId, userIds, { taskId: task._id, projectId: task.projectId }, type, title, body);
  }

  private async safe(name: string, job: () => Promise<number>) {
    try {
      const sent = await job();
      if (sent) this.logger.log(`Nhắc việc (${name}): đã gửi ${sent}`);
    } catch (error) {
      this.logger.error(`Nhắc việc (${name}) lỗi: ${(error as Error).message}`);
    }
  }
}
