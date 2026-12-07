import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomInt } from 'crypto';
import {
  Action,
  ErrorCode,
  ZALO_LINK_CODE_TTL_MINUTES,
  ZALO_PERSONAL_NOTIFICATION_TYPES,
  ZaloLinkKind,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { Project } from '../projects/schemas/project.schema';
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

@Injectable()
export class ZaloService {
  private readonly logger = new Logger(ZaloService.name);

  constructor(
    @InjectModel(ZaloLink.name) private readonly links: Model<ZaloLink>,
    @InjectModel(ZaloLinkCode.name) private readonly codes: Model<ZaloLinkCode>,
    @InjectModel(Project.name) private readonly projects: Model<Project>,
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
    return { enabled: this.enabled, ok: me.ok, bot: me.result ?? null, error: me.ok ? '' : me.description ?? '', linkedUsers: users, linkedGroups: groups };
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
  notifyUsers(workspaceId: Types.ObjectId, userIds: Types.ObjectId[], type: string, title: string, body: string, target: ZaloNotifyTarget) {
    if (!this.enabled || !userIds.length || !ZALO_PERSONAL_NOTIFICATION_TYPES.includes(type)) return;
    void this.sendToUsers(workspaceId, userIds, `🔔 ${title}\n${body}${this.linkLine(target)}`).catch((error) =>
      this.logger.warn(`Gửi Zalo cá nhân lỗi: ${(error as Error).message}`),
    );
  }

  /** Gửi tin vào nhóm Zalo của dự án (nếu đã kết nối). Không chặn luồng chính. */
  notifyProjectGroup(workspaceId: Types.ObjectId, projectId: Types.ObjectId, text: string, target: ZaloNotifyTarget = {}) {
    if (!this.enabled) return;
    void (async () => {
      const link = await this.links.findOne({ workspaceId, kind: ZaloLinkKind.Project, projectId }).lean().exec();
      if (link) await this.bot.sendMessage(link.chatId, `${text}${this.linkLine({ projectId, ...target })}`);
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
    await this.sendToUsers(workspaceId, [userId], `${text}${this.linkLine(target)}`);
  }

  private async sendToUsers(workspaceId: Types.ObjectId, userIds: Types.ObjectId[], text: string) {
    const links = await this.links.find({ workspaceId, kind: ZaloLinkKind.User, userId: { $in: userIds } }).select('chatId').lean().exec();
    for (const link of links) await this.bot.sendMessage(link.chatId, text);
  }

  /** Dòng "👉 Mở: …" dẫn về đúng chỗ trên web (WEB_PUBLIC_URL, VD https://ten-mien.vn/dashboard) */
  private linkLine(target: ZaloNotifyTarget): string {
    const web = (this.config.get<string>('WEB_PUBLIC_URL') ?? '').replace(/\/+$/, '');
    if (!web) return '';
    const path = target.leadId
      ? `/leads?lead=${target.leadId}`
      : target.projectId
        ? `/projects/${target.projectId}${target.taskId ? `?task=${target.taskId}` : target.projectCycleId ? `?cycle=${target.projectCycleId}` : ''}`
        : '/my-tasks';
    return `\n👉 ${web}${path}`;
  }

  // ---------- Hỗ trợ ----------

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
