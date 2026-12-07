import { ConfigService } from '@nestjs/config';
import { LeadStatus, WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { LeadsService } from '../src/leads/leads.service';
import { Lead } from '../src/leads/schemas/lead.schema';
import { Member } from '../src/members/schemas/member.schema';
import { NotificationsService } from '../src/notifications/notifications.service';
import { User } from '../src/users/schemas/user.schema';
import { Workspace } from '../src/workspaces/schemas/workspace.schema';

const chain = (value: unknown) => {
  const c = { select: () => c, sort: () => c, skip: () => c, limit: () => c, lean: () => c, exec: () => Promise.resolve(value) };
  return c;
};

describe('LeadsService (brief từ landing page)', () => {
  const workspaceId = new Types.ObjectId();
  const adminId = new Types.ObjectId();
  const brief = {
    brand: 'Cà phê Mộc', industry: 'F&B', brandType: 'Doanh nghiệp (Business Brand)', goals: ['Tăng nhận diện'],
    platforms: ['TikTok'], package: 'Xây kênh trọn gói A - Z', budget: 'Dưới $1,000 (~25tr VND)', timing: 'Ngay lập tức',
    name: 'Lan', phone: '0909000111', email: 'Lan@Example.com',
  };

  function build(opts: { duplicate?: boolean } = {}) {
    const leadId = new Types.ObjectId();
    const leads = {
      exists: jest.fn().mockResolvedValue(opts.duplicate ? { _id: leadId } : null),
      create: jest.fn(async (doc: Record<string, unknown>) => ({ ...doc, _id: leadId })),
    };
    const notifications = { createSystem: jest.fn().mockResolvedValue([]) } as unknown as NotificationsService;
    const service = new LeadsService(
      leads as unknown as Model<Lead>,
      { findOne: jest.fn().mockReturnValue(chain({ _id: workspaceId })) } as unknown as Model<Workspace>,
      { find: jest.fn().mockReturnValue(chain([{ userId: adminId }])) } as unknown as Model<Member>,
      {} as Model<User>,
      new PolicyService(),
      notifications,
      { get: jest.fn().mockReturnValue(undefined) } as unknown as ConfigService,
    );
    return { service, leads, notifications, leadId };
  }

  it('lưu brief, chuẩn hoá email và báo Admin', async () => {
    const { service, leads, notifications, leadId } = build();
    await expect(service.submitBrief(brief, { ip: '1.1.1.1', userAgent: 'Chrome' })).resolves.toEqual({ success: true });
    expect(leads.create).toHaveBeenCalledWith(expect.objectContaining({ workspaceId, brand: 'Cà phê Mộc', email: 'lan@example.com', ip: '1.1.1.1' }));
    expect(notifications.createSystem).toHaveBeenCalledWith(workspaceId, [adminId], { leadId }, 'lead.created', 'Có brief mới từ landing page', expect.stringContaining('Cà phê Mộc'));
  });

  it('bot điền ô ẩn hoặc gửi trùng trong 10 phút → không tạo bản mới', async () => {
    const bot = build();
    await bot.service.submitBrief({ ...brief, website: 'http://spam' }, { ip: '2.2.2.2', userAgent: '' });
    expect(bot.leads.create).not.toHaveBeenCalled();
    const dup = build({ duplicate: true });
    await dup.service.submitBrief(brief, { ip: '3.3.3.3', userAgent: '' });
    expect(dup.leads.create).not.toHaveBeenCalled();
  });

  it('giới hạn 5 brief / IP / 10 phút', async () => {
    const { service } = build();
    for (let i = 0; i < 5; i += 1) await service.submitBrief(brief, { ip: '4.4.4.4', userAgent: '' });
    await expect(service.submitBrief(brief, { ip: '4.4.4.4', userAgent: '' })).rejects.toMatchObject({ status: 429 });
  });

  it('chỉ Admin xem danh sách', async () => {
    const { service } = build();
    await expect(
      service.list({ userId: new Types.ObjectId().toString(), memberId: 'm', workspaceId: workspaceId.toString(), role: WorkspaceRole.Leader }, { status: LeadStatus.New }),
    ).rejects.toThrow();
  });
});
