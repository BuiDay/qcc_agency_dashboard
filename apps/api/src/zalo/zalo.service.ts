import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomInt } from 'crypto';
import {
  Action,
  CONTENT_TYPE_LABELS,
  ContentType,
  ErrorCode,
  TaskType,
  WorkspaceRole,
  ZALO_DIGEST_TYPE,
  ZALO_LINK_CODE_TTL_MINUTES,
  ZaloDeliveryStatus,
  ZALO_PERSONAL_NOTIFICATION_TYPES,
  ZaloLinkKind,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { richTextToPlain } from '../common/utils/rich-text';
import { PolicyService } from '../common/policy/policy.service';
import { Project } from '../projects/schemas/project.schema';
import { Member } from '../members/schemas/member.schema';
import { Notification } from '../tasks/schemas/notification.schema';
import { User } from '../users/schemas/user.schema';
import { ZaloDelivery } from './schemas/zalo-delivery.schema';
import { ZaloBotClient } from './zalo-bot.client';
import { ZaloLink, ZaloLinkCode } from './schemas/zalo-link.schema';

/** Tin nhắn bot nhận được (đã chuẩn hoá từ webhook) */
export interface ZaloIncoming {
  chatId: string;
  isGroup: boolean;
  text: string;
  senderName: string;
  chatName: string;
}

/** Liên kết tới trang web cho từng thông báo */
export interface ZaloNotifyTarget {
  taskId?: Types.ObjectId;
  projectId?: Types.ObjectId;
  projectCycleId?: Types.ObjectId;
  leadId?: Types.ObjectId;
}

/** Thông tin task để tin Zalo có đủ chi tiết (dự án, người phụ trách, hạn/giờ air…) */
export interface ZaloTaskInfo {
  title: string;
  projectId: Types.ObjectId;
  ownerId: Types.ObjectId;
  taskType?: TaskType | string;
  contentType?: ContentType | string;
  dueDate?: Date;
  airAt?: Date;
  description?: string;
  /** Người giao việc */
  actorId?: Types.ObjectId | string;
  /** Dòng cuối gợi ý việc cần làm, VD "Mở task để tiếp nhận hoặc báo bận." */
  hint?: string;
}

@Injectable()
export class ZaloService {
  private readonly logger = new Logger(ZaloService.name);

  constructor(
    @InjectModel(ZaloLink.name) private readonly links: Model<ZaloLink>,
    @InjectModel(ZaloLinkCode.name) private readonly codes: Model<ZaloLinkCode>,
    @InjectModel(Project.name) private readonly projects: Model<Project>,
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(ZaloDelivery.name) private readonly deliveries: Model<ZaloDelivery>,
    @InjectModel(Notification.name) private readonly notifications: Model<Notification>,
    @InjectModel(Member.name) private readonly members: Model<Member>,
    private readonly bot: ZaloBotClient,
    private readonly policy: PolicyService,
    private readonly config: ConfigService,
  ) {}

  get enabled() {
    return this.bot.enabled;
  }

  /** Link mở chat với bot (đặt ZALO_BOT_CHAT_URL, VD https://zalo.me/…) */
  get botUrl(): string {
    return this.config.get<string>('ZALO_BOT_CHAT_URL') ?? '';
  }

  // ---------- Tài khoản cá nhân ----------

  async myStatus(actor: Actor) {
    const link = await this.links.findOne(this.userScope(actor)).lean().exec();
    return {
      enabled: this.enabled,
      botUrl: this.botUrl,
      linked: Boolean(link),
      displayName: link?.displayName ?? '',
      linkedAt: (link as unknown as { createdAt?: Date } | null)?.createdAt ?? null,
    };
  }

  createUserCode(actor: Actor) {
    return this.createCode(actor, ZaloLinkKind.User, { userId: new Types.ObjectId(actor.userId) });
  }

  async unlinkUser(actor: Actor) {
    await this.links.deleteOne(this.userScope(actor)).exec();
    return { success: true };
  }

  // ---------- Nhóm Zalo của dự án ----------

  async projectStatus(actor: Actor, projectId: string) {
    const project = await this.loadProject(actor, projectId);
    const link = await this.links.findOne(this.projectScope(actor, project._id)).lean().exec();
    return { enabled: this.enabled, linked: Boolean(link), displayName: link?.displayName ?? '' };
  }

  async createProjectCode(actor: Actor, projectId: string) {
    const project = await this.loadProject(actor, projectId);
    this.assertManageProject(actor, project);
    return this.createCode(actor, ZaloLinkKind.Project, { projectId: project._id });
  }

  async unlinkProject(actor: Actor, projectId: string) {
    const project = await this.loadProject(actor, projectId);
    this.assertManageProject(actor, project);
    await this.links.deleteOne(this.projectScope(actor, project._id)).exec();
    return { success: true };
  }

  // ---------- Admin ----------

  async adminStatus(actor: Actor) {
    this.policy.assertCan(actor, Action.IntegrationsManage, { workspaceId: actor.workspaceId });
    const me = await this.bot.getMe();
    const workspaceId = new Types.ObjectId(actor.workspaceId);
    const [users, groups] = await Promise.all([
      this.links.countDocuments({ workspaceId, kind: ZaloLinkKind.User }).exec(),
      this.links.countDocuments({ workspaceId, kind: ZaloLinkKind.Project }).exec(),
    ]);
    return {
      enabled: this.enabled,
      ok: me.ok,
      bot: me.result ?? null,
      error: me.ok ? '' : me.description ?? '',
      linkedUsers: users,
      linkedGroups: groups,
      unlinkedMembers: await this.unlinkedMembers(workspaceId),
    };
  }

  /** Nhân sự nội bộ đang hoạt động chưa kết nối Zalo cá nhân (để Admin nhắc) */
  private async unlinkedMembers(workspaceId: Types.ObjectId) {
    const [members, linked] = await Promise.all([
      this.members.find({ workspaceId, active: true, role: { $ne: WorkspaceRole.Client } }).select('userId role').lean().exec(),
      this.links.find({ workspaceId, kind: ZaloLinkKind.User }).select('userId').lean().exec(),
    ]);
    const linkedIds = new Set(linked.map((link) => String(link.userId)));
    const pending = members.filter((member) => !linkedIds.has(String(member.userId)));
    const people = await this.users.find({ _id: { $in: pending.map((member) => member.userId) } }).select('name').lean().exec();
    return pending
      .map((member) => ({
        userId: String(member.userId),
        role: member.role,
        name: people.find((user) => String(user._id) === String(member.userId))?.name ?? '',
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  /** Đăng ký webhook với Zalo: {API_PUBLIC_URL}/api/zalo/webhook */
  async setupWebhook(actor: Actor) {
    this.policy.assertCan(actor, Action.IntegrationsManage, { workspaceId: actor.workspaceId });
    const apiUrl = (this.config.get<string>('API_PUBLIC_URL') ?? '').replace(/\/+$/, '');
    const secret = this.config.get<string>('ZALO_BOT_WEBHOOK_SECRET') ?? '';
    if (!apiUrl || !secret) {
      return { ok: false, error: 'Thiếu API_PUBLIC_URL hoặc ZALO_BOT_WEBHOOK_SECRET trong .env của API' };
    }
    const url = `${apiUrl}/api/zalo/webhook`;
    const result = await this.bot.setWebhook(url, secret);
    return { ok: result.ok, url, error: result.ok ? '' : result.description ?? '' };
  }

  // ---------- Webhook: tin nhắn gửi tới bot ----------

  /** Xác thực header bí mật của webhook (đặt khi setWebhook) */
  verifyWebhookSecret(header: string | undefined) {
    const secret = this.config.get<string>('ZALO_BOT_WEBHOOK_SECRET');
    return Boolean(secret) && header === secret;
  }

  /** Người dùng / nhóm gửi mã 6 số cho bot → hoàn tất kết nối và trả lời */
  async handleIncoming(message: ZaloIncoming) {
    const code = message.text.match(/\b(\d{6})\b/)?.[1];
    if (!code) {
      if (!message.isGroup) {
        await this.bot.sendMessage(message.chatId, 'Chào bạn! Để nhận thông báo QCC qua Zalo: vào web QCC → Thông báo → "Kết nối Zalo", rồi gửi mã 6 số vào đây.');
      }
      return;
    }
    const pending = await this.codes.findOne({ code, expiresAt: { $gt: new Date() } }).exec();
    if (!pending) {
      await this.bot.sendMessage(message.chatId, 'Mã không đúng hoặc đã hết hạn. Vui lòng tạo mã mới trên web QCC.');
      return;
    }
    const isProject = pending.kind === ZaloLinkKind.Project;
    if (isProject !== message.isGroup) {
      await this.bot.sendMessage(
        message.chatId,
        isProject ? 'Mã này dùng để kết nối NHÓM dự án – hãy gửi mã trong nhóm Zalo đã thêm bot.' : 'Mã này dùng cho tài khoản cá nhân – hãy nhắn riêng cho bot.',
      );
      return;
    }
    const scope = {
      workspaceId: pending.workspaceId,
      kind: pending.kind,
      ...(pending.userId ? { userId: pending.userId } : {}),
      ...(pending.projectId ? { projectId: pending.projectId } : {}),
    };
    await this.links
      .findOneAndUpdate(
        scope,
        { $set: { ...scope, chatId: message.chatId, displayName: message.isGroup ? message.chatName : message.senderName, linkedBy: pending.createdBy } },
        { upsert: true },
      )
      .exec();
    await pending.deleteOne();
    const projectName = pending.projectId ? (await this.projects.findById(pending.projectId).select('name').lean().exec())?.name : '';
    await this.bot.sendMessage(
      message.chatId,
      isProject
        ? `✅ Đã kết nối nhóm với dự án "${projectName}". Nhóm sẽ nhận thông báo việc mới, bài đã air, khách duyệt.`
        : '✅ Đã kết nối tài khoản QCC. Bạn sẽ nhận thông báo việc cần làm qua Zalo.',
    );
  }

  // ---------- Gửi thông báo ----------

  /** Gửi thông báo cá nhân (chỉ loại "việc cần làm") tới người đã kết nối Zalo. Không chặn luồng chính. */
  notifyUsers(
    workspaceId: Types.ObjectId,
    userIds: Types.ObjectId[],
    type: string,
    title: string,
    body: string,
    target: ZaloNotifyTarget,
    task?: ZaloTaskInfo,
    /** userId → id thông báo web (mở link Zalo thì đánh dấu đã đọc) */
    notificationIds?: Map<string, Types.ObjectId>,
  ) {
    if (!this.enabled || !userIds.length || !ZALO_PERSONAL_NOTIFICATION_TYPES.includes(type)) return;
    void (async () => {
      // Có thông tin task → tin dạng thẻ chi tiết thay cho câu ngắn của web
      const text = task
        ? `🔔 ${title}\n📌 ${task.title}\n${await this.taskDetail(task, true)}${task.hint ? `\n\n${task.hint}` : ''}`
        : `🔔 ${title}\n${body}`;
      await this.sendTracked(workspaceId, userIds, text, target, type, notificationIds);
    })().catch((error) => this.logger.warn(`Gửi Zalo cá nhân lỗi: ${(error as Error).message}`));
  }

  /** Gửi tin vào nhóm Zalo của dự án (nếu đã kết nối). Không chặn luồng chính. */
  notifyProjectGroup(workspaceId: Types.ObjectId, projectId: Types.ObjectId, text: string, target: ZaloNotifyTarget = {}, task?: ZaloTaskInfo) {
    if (!this.enabled) return;
    void (async () => {
      const link = await this.links.findOne({ workspaceId, kind: ZaloLinkKind.Project, projectId }).lean().exec();
      if (!link) return;
      // Nhóm đã là của dự án → không lặp tên dự án
      const detail = task ? `\n${await this.taskDetail(task, false)}` : '';
      await this.bot.sendMessage(link.chatId, `${text}${detail}${this.linkLine({ projectId, ...target })}`);
    })().catch((error) => this.logger.warn(`Gửi Zalo nhóm lỗi: ${(error as Error).message}`));
  }

  /** Người đã kết nối Zalo cá nhân trong workspace (dùng cho bản tin sáng) */
  async linkedUserIds(workspaceId: Types.ObjectId): Promise<Types.ObjectId[]> {
    if (!this.enabled) return [];
    const links = await this.links.find({ workspaceId, kind: ZaloLinkKind.User }).select('userId').lean().exec();
    return links.map((link) => link.userId).filter((id): id is Types.ObjectId => Boolean(id));
  }

  /** Gửi thẳng 1 tin cho 1 người (bản tin sáng – không qua thông báo web) */
  async sendToUser(workspaceId: Types.ObjectId, userId: Types.ObjectId, text: string, target: ZaloNotifyTarget = {}) {
    if (!this.enabled) return;
    await this.sendTracked(workspaceId, [userId], text, target, ZALO_DIGEST_TYPE);
  }

  /**
   * Gửi từng người + ghi nhật ký (đã gửi / lỗi / chưa kết nối).
   * Link trong tin kèm ?z=<id nhật ký> để biết người nhận đã bấm mở.
   */
  private async sendTracked(
    workspaceId: Types.ObjectId,
    userIds: Types.ObjectId[],
    text: string,
    target: ZaloNotifyTarget,
    type: string,
    notificationIds?: Map<string, Types.ObjectId>,
  ) {
    const links = await this.links
      .find({ workspaceId, kind: ZaloLinkKind.User, userId: { $in: userIds } })
      .select('chatId userId')
      .lean()
      .exec();
    for (const userId of userIds) {
      const link = links.find((item) => item.userId && String(item.userId) === String(userId));
      const base = {
        workspaceId,
        userId,
        type,
        ...(target.taskId ? { taskId: target.taskId } : {}),
        ...(target.projectId ? { projectId: target.projectId } : {}),
        ...(notificationIds?.get(String(userId)) ? { notificationId: notificationIds.get(String(userId)) } : {}),
      };
      if (!link) {
        await this.deliveries.create({ ...base, status: ZaloDeliveryStatus.NotLinked });
        continue;
      }
      const delivery = await this.deliveries.create({ ...base, status: ZaloDeliveryStatus.Sent });
      const result = await this.bot.sendMessage(link.chatId, `${text}${this.linkLine(target, delivery._id)}`);
      if (!result.ok) {
        await this.deliveries
          .updateOne({ _id: delivery._id }, { $set: { status: ZaloDeliveryStatus.Failed, error: result.description ?? `Lỗi ${result.error_code ?? ''}`.trim() } })
          .exec();
      }
    }
  }

  // ---------- Theo dõi gửi / mở ----------

  /** Người nhận bấm link trong tin Zalo → ghi "đã mở" + đánh dấu thông báo web đã đọc. Chỉ chính người nhận. */
  async markOpened(actor: Actor, deliveryId: string) {
    if (!Types.ObjectId.isValid(deliveryId)) return { success: false };
    const userId = new Types.ObjectId(actor.userId);
    const delivery = await this.deliveries
      .findOneAndUpdate(
        { _id: new Types.ObjectId(deliveryId), workspaceId: new Types.ObjectId(actor.workspaceId), userId, openedAt: { $exists: false } },
        { $set: { openedAt: new Date() } },
        { new: true },
      )
      .lean()
      .exec();
    if (delivery?.notificationId) {
      await this.notifications.updateOne({ _id: delivery.notificationId, userId, readAt: { $exists: false } }, { $set: { readAt: new Date() } }).exec();
    }
    return { success: Boolean(delivery) };
  }

  /** Tin Zalo gần nhất của task cho từng người nhận (hiện trong chi tiết task) */
  async taskDeliveries(actor: Actor, taskId: string) {
    this.policy.assertCan(actor, Action.TasksRead, { workspaceId: actor.workspaceId });
    if (!Types.ObjectId.isValid(taskId)) throw new NotFoundException(ErrorCode.NotFound);
    const rows = await this.deliveries
      .find({ workspaceId: new Types.ObjectId(actor.workspaceId), taskId: new Types.ObjectId(taskId) })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean()
      .exec();
    // Mỗi người 1 dòng: tin mới nhất (+ đếm số tin đã gửi)
    const latest = new Map<string, (typeof rows)[number] & { total: number }>();
    for (const row of rows) {
      const key = String(row.userId);
      const current = latest.get(key);
      if (current) current.total += 1;
      else latest.set(key, { ...row, total: 1 });
    }
    const people = await this.users
      .find({ _id: { $in: [...latest.values()].map((row) => row.userId) } })
      .select('name')
      .lean()
      .exec();
    return [...latest.values()].map((row) => ({
      userId: String(row.userId),
      name: people.find((user) => String(user._id) === String(row.userId))?.name ?? '',
      type: row.type,
      status: row.status,
      error: row.error ?? '',
      sentAt: row.createdAt ?? null,
      openedAt: row.openedAt ?? null,
      total: row.total,
    }));
  }

  /** Dòng "👉 …" dẫn về đúng chỗ trên web (WEB_PUBLIC_URL, VD https://ten-mien.vn/dashboard); ?z= để ghi "đã mở" */
  private linkLine(target: ZaloNotifyTarget, deliveryId?: Types.ObjectId): string {
    const web = (this.config.get<string>('WEB_PUBLIC_URL') ?? '').replace(/\/+$/, '');
    if (!web) return '';
    const path = target.leadId
      ? `/leads?lead=${target.leadId}`
      : target.projectId
        ? `/projects/${target.projectId}${target.taskId ? `?task=${target.taskId}` : target.projectCycleId ? `?cycle=${target.projectCycleId}` : ''}`
        : '/my-tasks';
    const tracking = deliveryId ? `${path.includes('?') ? '&' : '?'}z=${deliveryId}` : '';
    return `\n👉 ${web}${path}${tracking}`;
  }

  // ---------- Hỗ trợ ----------

  /** Các dòng chi tiết task: dự án, phụ trách, loại, hạn/giờ air, người giao, mô tả ngắn */
  private async taskDetail(task: ZaloTaskInfo, withProject: boolean): Promise<string> {
    const ids = [task.ownerId, ...(task.actorId ? [task.actorId] : [])].map((id) => new Types.ObjectId(String(id)));
    const [project, people] = await Promise.all([
      withProject ? this.projects.findById(task.projectId).select('name').lean().exec() : null,
      this.users.find({ _id: { $in: ids } }).select('name').lean().exec(),
    ]);
    const nameOf = (id?: Types.ObjectId | string) => (id ? people.find((user) => String(user._id) === String(id))?.name : undefined);
    const isPublication = task.taskType === TaskType.Publication;
    const contentLabel = task.contentType ? CONTENT_TYPE_LABELS[task.contentType as ContentType] : undefined;
    const description = richTextToPlain(task.description).replace(/\s+/g, ' ');
    const giver = String(task.actorId ?? '') !== String(task.ownerId) ? nameOf(task.actorId) : undefined;
    const lines = [
      project?.name ? `📁 Dự án: ${project.name}` : '',
      `👤 Phụ trách: ${nameOf(task.ownerId) ?? '—'}`,
      isPublication ? `🎬 Lịch lên bài${contentLabel ? ` · ${contentLabel}` : ''}` : '',
      isPublication && task.airAt ? `🕒 Giờ air: ${this.formatDateTime(task.airAt)}` : '',
      task.dueDate ? `📅 Hạn: ${this.formatDate(task.dueDate)}` : isPublication ? '' : '📅 Hạn: chưa đặt',
      giver ? `✍️ Giao bởi: ${giver}` : '',
      description ? `📝 ${description.length > 160 ? `${description.slice(0, 157)}…` : description}` : '',
    ];
    return lines.filter(Boolean).join('\n');
  }

  private formatDate(date: Date) {
    return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(date));
  }

  private formatDateTime(date: Date) {
    const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(date));
    return `${time} ${this.formatDate(date)}`;
  }

  private async createCode(actor: Actor, kind: ZaloLinkKind, owner: { userId?: Types.ObjectId; projectId?: Types.ObjectId }) {
    const expiresAt = new Date(Date.now() + ZALO_LINK_CODE_TTL_MINUTES * 60_000);
    // Mỗi tài khoản/dự án chỉ giữ 1 mã còn hiệu lực
    await this.codes.deleteMany({ workspaceId: new Types.ObjectId(actor.workspaceId), kind, ...owner }).exec();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = String(randomInt(100000, 1000000));
      try {
        await this.codes.create({ code, workspaceId: new Types.ObjectId(actor.workspaceId), kind, ...owner, createdBy: new Types.ObjectId(actor.userId), expiresAt });
        return { code, expiresAt, botUrl: this.botUrl, enabled: this.enabled };
      } catch {
        // Trùng mã (rất hiếm) → thử mã khác
      }
    }
    throw new ForbiddenException(ErrorCode.Conflict);
  }

  private userScope(actor: Actor) {
    return { workspaceId: new Types.ObjectId(actor.workspaceId), kind: ZaloLinkKind.User, userId: new Types.ObjectId(actor.userId) };
  }

  private projectScope(actor: Actor, projectId: Types.ObjectId) {
    return { workspaceId: new Types.ObjectId(actor.workspaceId), kind: ZaloLinkKind.Project, projectId };
  }

  private async loadProject(actor: Actor, projectId: string) {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException(ErrorCode.NotFound);
    const project = await this.projects
      .findOne({ _id: new Types.ObjectId(projectId), workspaceId: new Types.ObjectId(actor.workspaceId), archived: false })
      .lean()
      .exec();
    if (!project) throw new NotFoundException(ErrorCode.NotFound);
    this.policy.assertCan(actor, Action.ProjectsRead, { workspaceId: actor.workspaceId });
    return project;
  }

  /** Kết nối / ngắt nhóm Zalo: Leader dự án hoặc Admin */
  private assertManageProject(actor: Actor, project: { leaderIds: Types.ObjectId[] }) {
    this.policy.assertCan(actor, Action.ProjectsManageMembers, {
      workspaceId: actor.workspaceId,
      projectLeaderIds: project.leaderIds.map((id) => id.toString()),
    });
  }
}
