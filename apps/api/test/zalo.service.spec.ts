import { ConfigService } from '@nestjs/config';
import { ContentType, TaskType, WorkspaceRole, ZaloDeliveryStatus, ZaloLinkKind } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { Project } from '../src/projects/schemas/project.schema';
import { Member } from '../src/members/schemas/member.schema';
import { Notification } from '../src/tasks/schemas/notification.schema';
import { User } from '../src/users/schemas/user.schema';
import { ZaloDelivery } from '../src/zalo/schemas/zalo-delivery.schema';
import { ZaloLink, ZaloLinkCode } from '../src/zalo/schemas/zalo-link.schema';
import { ZaloBotClient } from '../src/zalo/zalo-bot.client';
import { parseZaloUpdate } from '../src/zalo/zalo-webhook.parser';
import { ZaloService } from '../src/zalo/zalo.service';

const lean = (value: unknown) => {
  const c = { select: () => c, lean: () => c, exec: () => Promise.resolve(value) };
  return c;
};

describe('Zalo Bot', () => {
  const workspaceId = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const leaderId = new Types.ObjectId();
  const env: Record<string, string> = {
    ZALO_BOT_TOKEN: 'test-token',
    ZALO_BOT_WEBHOOK_SECRET: 'sec',
    WEB_PUBLIC_URL: 'https://qcc.vn/dashboard',
  };

  function build(pendingCode: unknown = null, sendResult: unknown = { ok: true }) {
    const bot = { enabled: true, sendMessage: jest.fn().mockResolvedValue(sendResult) } as unknown as ZaloBotClient;
    const links = {
      findOneAndUpdate: jest.fn().mockReturnValue({ exec: () => Promise.resolve({}) }),
      find: jest.fn().mockReturnValue(lean([{ chatId: 'chat-1', userId }])),
      findOne: jest.fn().mockReturnValue(lean({ chatId: 'group-1' })),
    };
    const users = { find: jest.fn().mockReturnValue(lean([{ _id: userId, name: 'Phạm Thu Hà' }, { _id: leaderId, name: 'Trần Minh Anh' }])) };
    const deliveryId = new Types.ObjectId();
    const deliveries = {
      create: jest.fn(async (doc: Record<string, unknown>) => ({ _id: deliveryId, ...doc })),
      updateOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve({}) }),
      findOneAndUpdate: jest.fn().mockReturnValue(lean({ _id: deliveryId, notificationId: new Types.ObjectId() })),
    };
    const notifications = { updateOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve({}) }) };
    const members = { find: jest.fn().mockReturnValue(lean([{ userId, role: WorkspaceRole.Designer }, { userId: leaderId, role: WorkspaceRole.Leader }])) };
    const codes = { findOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve(pendingCode) }) };
    const service = new ZaloService(
      links as unknown as Model<ZaloLink>,
      codes as unknown as Model<ZaloLinkCode>,
      { findById: jest.fn().mockReturnValue(lean({ name: 'Cà phê Mộc' })) } as unknown as Model<Project>,
      users as unknown as Model<User>,
      deliveries as unknown as Model<ZaloDelivery>,
      notifications as unknown as Model<Notification>,
      members as unknown as Model<Member>,
      bot,
      new PolicyService(),
      { get: (key: string) => env[key] } as unknown as ConfigService,
    );
    return { service, bot, links, deliveries, deliveryId, notifications };
  }
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  it('đọc dữ liệu webhook (cả dạng { result: { message } } lẫn { message })', () => {
    expect(parseZaloUpdate({ result: { event_name: 'message.text.received', message: { text: ' 123456 ', chat: { id: 'c1', chat_type: 'PRIVATE' }, from: { id: 'u1', display_name: 'Lan' } } } }))
      .toEqual({ chatId: 'c1', isGroup: false, text: '123456', senderName: 'Lan', chatName: 'Nhóm Zalo' });
    expect(parseZaloUpdate({ message: { text: 'hi', chat: { id: 'g1', chat_type: 'GROUP' } } })?.isGroup).toBe(true);
    expect(parseZaloUpdate({ foo: 1 })).toBeNull();
  });

  it('gửi mã 6 số trong chat riêng → kết nối tài khoản và trả lời', async () => {
    const pending = { kind: ZaloLinkKind.User, workspaceId, userId, createdBy: userId, deleteOne: jest.fn() };
    const { service, bot, links } = build(pending);
    await service.handleIncoming({ chatId: 'chat-1', isGroup: false, text: 'mã của tôi 123456', senderName: 'Lan', chatName: '' });
    expect(links.findOneAndUpdate).toHaveBeenCalledWith(
      { workspaceId, kind: ZaloLinkKind.User, userId },
      { $set: expect.objectContaining({ chatId: 'chat-1', displayName: 'Lan' }) },
      { upsert: true },
    );
    expect(pending.deleteOne).toHaveBeenCalled();
    expect(bot.sendMessage).toHaveBeenCalledWith('chat-1', expect.stringContaining('Đã kết nối tài khoản'));
  });

  it('mã nhóm dự án gửi trong chat riêng → từ chối, không kết nối', async () => {
    const pending = { kind: ZaloLinkKind.Project, workspaceId, projectId, createdBy: userId, deleteOne: jest.fn() };
    const { service, bot, links } = build(pending);
    await service.handleIncoming({ chatId: 'chat-1', isGroup: false, text: '654321', senderName: 'Lan', chatName: '' });
    expect(links.findOneAndUpdate).not.toHaveBeenCalled();
    expect(bot.sendMessage).toHaveBeenCalledWith('chat-1', expect.stringContaining('NHÓM'));
  });

  it('chỉ gửi Zalo cá nhân cho loại "việc cần làm", kèm link mở đúng task', async () => {
    const { service, bot } = build();
    service.notifyUsers(workspaceId, [userId], 'task.commented', 'Bình luận mới', 'x', {});
    await flush();
    expect(bot.sendMessage).not.toHaveBeenCalled();

    const taskId = new Types.ObjectId();
    service.notifyUsers(workspaceId, [userId], 'task.created', 'Bạn được giao task mới', '"Banner"', { projectId, taskId });
    await flush();
    expect(bot.sendMessage).toHaveBeenCalledWith('chat-1', expect.stringContaining(`https://qcc.vn/dashboard/projects/${projectId}?task=${taskId}`));
  });

  it('task mới: tin Zalo dạng thẻ chi tiết (dự án, phụ trách, loại, giờ air, hạn, người giao, gợi ý)', async () => {
    const { service, bot } = build();
    const task = {
      title: 'Video review sản phẩm',
      projectId,
      ownerId: userId,
      taskType: TaskType.Publication,
      contentType: ContentType.Video,
      airAt: new Date('2026-12-10T19:30:00+07:00'),
      dueDate: new Date('2026-12-09T12:00:00+07:00'),
      description: '<p>Quay 60s,   có phụ đề</p>',
      actorId: leaderId,
      hint: 'Mở task để Tiếp nhận hoặc Báo bận (kèm lý do).',
    };
    service.notifyUsers(workspaceId, [userId], 'task.created', 'Bạn được giao task mới', 'x', { projectId }, task);
    await flush();
    const text = (bot.sendMessage as jest.Mock).mock.calls[0][1] as string;
    expect(text).toContain('📌 Video review sản phẩm');
    expect(text).toContain('📁 Dự án: Cà phê Mộc');
    expect(text).toContain('👤 Phụ trách: Phạm Thu Hà');
    expect(text).toContain('🎬 Lịch lên bài · Video');
    expect(text).toContain('🕒 Giờ air: 19:30 10/12/2026');
    expect(text).toContain('📅 Hạn: 09/12/2026');
    expect(text).toContain('✍️ Giao bởi: Trần Minh Anh');
    expect(text).toContain('📝 Quay 60s, có phụ đề');
    expect(text).toContain('Tiếp nhận hoặc Báo bận');

    // Tin nhóm: không lặp tên dự án
    service.notifyProjectGroup(workspaceId, projectId, '🆕 Việc mới: "Video review sản phẩm"', {}, task);
    await flush();
    const group = (bot.sendMessage as jest.Mock).mock.calls[1];
    expect(group[0]).toBe('group-1');
    expect(group[1]).toContain('👤 Phụ trách: Phạm Thu Hà');
    expect(group[1]).not.toContain('📁 Dự án');
  });

  it('ghi nhật ký gửi: đã gửi (link kèm ?z=), lỗi Zalo, chưa kết nối; mở link → đã mở + thông báo đã đọc', async () => {
    const taskId = new Types.ObjectId();
    const notificationId = new Types.ObjectId();
    const { service, bot, deliveries, deliveryId, notifications } = build();
    service.notifyUsers(workspaceId, [userId, leaderId], 'task.created', 'Bạn được giao task mới', 'x', { projectId, taskId }, undefined, new Map([[String(userId), notificationId]]));
    await flush();
    await flush();
    expect(deliveries.create).toHaveBeenCalledWith(expect.objectContaining({ userId, taskId, notificationId, status: ZaloDeliveryStatus.Sent }));
    // leaderId chưa kết nối Zalo
    expect(deliveries.create).toHaveBeenCalledWith(expect.objectContaining({ userId: leaderId, status: ZaloDeliveryStatus.NotLinked }));
    expect(bot.sendMessage).toHaveBeenCalledWith('chat-1', expect.stringContaining(`?task=${taskId}&z=${deliveryId}`));

    const failed = build(null, { ok: false, description: 'User blocked bot' });
    failed.service.notifyUsers(workspaceId, [userId], 'task.created', 'T', 'x', { projectId, taskId });
    await flush();
    await flush();
    expect(failed.deliveries.updateOne).toHaveBeenCalledWith({ _id: failed.deliveryId }, { $set: { status: ZaloDeliveryStatus.Failed, error: 'User blocked bot' } });

    const actor = { userId: String(userId), workspaceId: String(workspaceId), role: WorkspaceRole.Designer } as never;
    expect(await service.markOpened(actor, String(deliveryId))).toEqual({ success: true });
    expect(notifications.updateOne).toHaveBeenCalled();
    expect(await service.markOpened(actor, 'khong-hop-le')).toEqual({ success: false });
  });

  it('webhook chỉ nhận khi đúng header bí mật', () => {
    const { service } = build();
    expect(service.verifyWebhookSecret('sec')).toBe(true);
    expect(service.verifyWebhookSecret('wrong')).toBe(false);
    expect(service.verifyWebhookSecret(undefined)).toBe(false);
  });
});
