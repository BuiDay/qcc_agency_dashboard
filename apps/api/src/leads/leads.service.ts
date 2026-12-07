import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Action, ErrorCode, LEAD_STATUS_LABELS, LEAD_STATUS_ORDER, LeadStatus, WorkspaceRole } from '@qcc/shared';
import { FilterQuery, Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { Member } from '../members/schemas/member.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { User } from '../users/schemas/user.schema';
import { Workspace } from '../workspaces/schemas/workspace.schema';
import { CreateBriefDto } from './dto/create-brief.dto';
import { CreateLeadNoteDto, ListLeadsQueryDto, UpdateLeadDto } from './dto/lead-admin.dto';
import { Lead, LeadDocument } from './schemas/lead.schema';

/** Chống spam form công khai: tối đa N brief / IP trong cửa sổ thời gian (bộ nhớ tiến trình) */
const RATE_LIMIT = { max: 5, windowMs: 10 * 60 * 1000 };
/** Gửi lại cùng email + SĐT trong khoảng này → coi là trùng, không tạo bản mới */
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

export interface BriefRequestMeta {
  ip: string;
  userAgent: string;
}

@Injectable()
export class LeadsService {
  private readonly hits = new Map<string, number[]>();

  constructor(
    @InjectModel(Lead.name) private readonly leads: Model<Lead>,
    @InjectModel(Workspace.name) private readonly workspaces: Model<Workspace>,
    @InjectModel(Member.name) private readonly members: Model<Member>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly policy: PolicyService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  // ---------- Công khai: landing page ----------

  /** Nhận brief từ landing page: chống bot (ô ẩn) + giới hạn tần suất + chống gửi trùng, rồi báo Admin */
  async submitBrief(dto: CreateBriefDto, meta: BriefRequestMeta): Promise<{ success: true }> {
    // Bot điền ô ẩn → trả thành công giả, không lưu
    if (dto.website) return { success: true };
    this.assertRate(meta.ip);
    const workspaceId = await this.leadsWorkspaceId();
    const email = dto.email.toLowerCase();

    const duplicate = await this.leads.exists({
      workspaceId,
      email,
      phone: dto.phone,
      createdAt: { $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    });
    if (duplicate) return { success: true };

    const lead = await this.leads.create({
      workspaceId,
      brand: dto.brand,
      market: dto.market ?? '',
      industry: dto.industry,
      links: dto.links ?? '',
      brandType: dto.brandType,
      goals: dto.goals,
      platforms: dto.platforms,
      package: dto.package,
      ...(dto.qVideo !== undefined ? { qVideo: dto.qVideo } : {}),
      ...(dto.qPost !== undefined ? { qPost: dto.qPost } : {}),
      budget: dto.budget,
      timing: dto.timing,
      name: dto.name,
      phone: dto.phone,
      email,
      channel: dto.channel ?? '',
      note: dto.note ?? '',
      utm: { source: dto.utm?.source ?? '', medium: dto.utm?.medium ?? '', campaign: dto.utm?.campaign ?? '' },
      pageUrl: dto.pageUrl ?? '',
      ip: meta.ip,
      userAgent: meta.userAgent.slice(0, 300),
    });

    const admins = await this.members
      .find({ workspaceId, role: WorkspaceRole.Admin, active: true })
      .select('userId')
      .lean()
      .exec();
    await this.notifications.createSystem(
      workspaceId,
      admins.map((member) => member.userId as Types.ObjectId),
      { leadId: lead._id },
      'lead.created',
      'Có brief mới từ landing page',
      `${lead.brand} (${lead.industry}) – ${lead.name}, ${lead.phone}. Ngân sách: ${lead.budget || 'chưa chọn'}.`,
    );
    return { success: true };
  }

  // ---------- Admin ----------

  async list(actor: Actor, query: ListLeadsQueryDto) {
    this.assertAdmin(actor);
    const workspaceId = new Types.ObjectId(actor.workspaceId);
    const filter: FilterQuery<Lead> = { workspaceId };
    if (query.status) filter.status = query.status;
    const keyword = query.q?.trim();
    if (keyword) {
      const pattern = new RegExp(keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ brand: pattern }, { name: pattern }, { phone: pattern }, { email: pattern }, { industry: pattern }];
    }
    const limit = query.limit ?? 30;
    const page = query.page ?? 1;
    const [items, total, grouped] = await Promise.all([
      this.leads.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select('-notes -userAgent -ip').lean().exec(),
      this.leads.countDocuments(filter).exec(),
      this.leads.aggregate<{ _id: LeadStatus; count: number }>([{ $match: { workspaceId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]).exec(),
    ]);
    const counts = Object.fromEntries(LEAD_STATUS_ORDER.map((status) => [status, grouped.find((item) => item._id === status)?.count ?? 0]));
    return { items, total, page, limit, counts };
  }

  async get(actor: Actor, id: string) {
    this.assertAdmin(actor);
    const lead = await this.find(actor, id);
    return this.withNames(lead.toObject());
  }

  /** Đổi trạng thái / người phụ trách; đổi trạng thái tự ghi vào lịch sử chăm sóc */
  async update(actor: Actor, id: string, dto: UpdateLeadDto) {
    this.assertAdmin(actor);
    const lead = await this.find(actor, id);
    const now = new Date();
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    const push: Record<string, unknown>[] = [];

    if (dto.status && dto.status !== lead.status) {
      set.status = dto.status;
      if (lead.status === LeadStatus.New && !lead.contactedAt) set.contactedAt = now;
      if (dto.status === LeadStatus.Won || dto.status === LeadStatus.Lost) set.closedAt = now;
      else unset.closedAt = 1;
      push.push({
        by: new Types.ObjectId(actor.userId),
        kind: 'status',
        body: `${LEAD_STATUS_LABELS[lead.status]} → ${LEAD_STATUS_LABELS[dto.status]}`,
        at: now,
      });
    }
    if (dto.assigneeId === null) unset.assigneeId = 1;
    else if (dto.assigneeId) {
      const ok = await this.members.exists({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        userId: new Types.ObjectId(dto.assigneeId),
        active: true,
        role: { $ne: WorkspaceRole.Client },
      });
      if (!ok) throw new BadRequestException(ErrorCode.ValidationFailed);
      set.assigneeId = new Types.ObjectId(dto.assigneeId);
    }
    if (!Object.keys(set).length && !Object.keys(unset).length) return this.withNames(lead.toObject());

    const updated = await this.leads
      .findOneAndUpdate(
        { _id: lead._id, workspaceId: lead.workspaceId },
        {
          ...(Object.keys(set).length ? { $set: set } : {}),
          ...(Object.keys(unset).length ? { $unset: unset } : {}),
          ...(push.length ? { $push: { notes: { $each: push } } } : {}),
        },
        { new: true, runValidators: true },
      )
      .lean()
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    return this.withNames(updated);
  }

  async addNote(actor: Actor, id: string, dto: CreateLeadNoteDto) {
    this.assertAdmin(actor);
    const lead = await this.find(actor, id);
    const updated = await this.leads
      .findOneAndUpdate(
        { _id: lead._id, workspaceId: lead.workspaceId },
        {
          $push: { notes: { by: new Types.ObjectId(actor.userId), kind: 'note', body: dto.body, at: new Date() } },
          // Có ghi chú đầu tiên khi còn "Mới" → coi như đã liên hệ
          ...(lead.status === LeadStatus.New ? { $set: { status: LeadStatus.Contacted, contactedAt: new Date() } } : {}),
        },
        { new: true, runValidators: true },
      )
      .lean()
      .exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    return this.withNames(updated);
  }

  // ---------- Hỗ trợ ----------

  private assertAdmin(actor: Actor) {
    this.policy.assertCan(actor, Action.LeadsManage, { workspaceId: actor.workspaceId });
  }

  private async find(actor: Actor, id: string): Promise<LeadDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException(ErrorCode.NotFound);
    const lead = await this.leads.findOne({ _id: new Types.ObjectId(id), workspaceId: new Types.ObjectId(actor.workspaceId) }).exec();
    if (!lead) throw new NotFoundException(ErrorCode.NotFound);
    return lead;
  }

  /** Gắn tên người phụ trách + người viết ghi chú */
  private async withNames<T extends { assigneeId?: Types.ObjectId; notes?: { by: Types.ObjectId }[] }>(lead: T) {
    const ids = [lead.assigneeId, ...(lead.notes ?? []).map((note) => note.by)].filter((id): id is Types.ObjectId => Boolean(id));
    const users = ids.length ? await this.users.find({ _id: { $in: ids } }).select('name').lean().exec() : [];
    const nameOf = new Map(users.map((user) => [user._id.toString(), user.name]));
    return {
      ...lead,
      assigneeName: lead.assigneeId ? nameOf.get(lead.assigneeId.toString()) ?? 'Không rõ' : null,
      notes: (lead.notes ?? []).map((note) => ({ ...note, byName: nameOf.get(note.by.toString()) ?? 'Không rõ' })),
    };
  }

  /** Workspace nhận brief: LEADS_WORKSPACE_ID, không đặt thì workspace đầu tiên (app 1 agency) */
  private async leadsWorkspaceId(): Promise<Types.ObjectId> {
    const configured = this.config.get<string>('LEADS_WORKSPACE_ID');
    if (configured && Types.ObjectId.isValid(configured)) return new Types.ObjectId(configured);
    const first = await this.workspaces.findOne().sort({ _id: 1 }).select('_id').lean().exec();
    if (!first) throw new NotFoundException(ErrorCode.NotFound);
    return first._id as Types.ObjectId;
  }

  private assertRate(ip: string) {
    const now = Date.now();
    const recent = (this.hits.get(ip) ?? []).filter((at) => now - at < RATE_LIMIT.windowMs);
    if (recent.length >= RATE_LIMIT.max) {
      throw new HttpException('TOO_MANY_REQUESTS', HttpStatus.TOO_MANY_REQUESTS);
    }
    recent.push(now);
    this.hits.set(ip, recent);
    // Dọn bộ nhớ khi quá nhiều IP
    if (this.hits.size > 5000) this.hits.clear();
  }
}
