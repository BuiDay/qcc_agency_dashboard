import { ConfigService } from '@nestjs/config';
import { ZaloLinkKind } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { Project } from '../src/projects/schemas/project.schema';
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
  const env: Record<string, string> = {
    ZALO_BOT_TOKEN: 'test-token',
    ZALO_BOT_WEBHOOK_SECRET: 'sec',
    WEB_PUBLIC_URL: 'https://qcc.vn/dashboard',
  };

  function build(pendingCode: unknown = null) {
    const bot = { enabled: true, sendMessage: jest.fn().mockResolvedValue({ ok: true }) } as unknown as ZaloBotClient;
    const links = {
      findOneAndUpdate: jest.fn().mockReturnValue({ exec: () => Promise.resolve({}) }),
      find: jest.fn().mockReturnValue(lean([{ chatId: 'chat-1' }])),
      findOne: jest.fn().mockReturnValue(lean({ chatId: 'group-1' })),
    };
    const codes = { findOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve(pendingCode) }) };
    const service = new ZaloService(
      links as unknown as Model<ZaloLink>,
      codes as unknown as Model<ZaloLinkCode>,
      { findById: jest.fn().mockReturnValue(lean({ name: 'Cà phê Mộc' })) } as unknown as Model<Project>,
      bot,
      new PolicyService(),
      { get: (key: string) => env[key] } as unknown as ConfigService,
    );
    return { service, bot, links };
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

  it('webhook chỉ nhận khi đúng header bí mật', () => {
    const { service } = build();
    expect(service.verifyWebhookSecret('sec')).toBe(true);
    expect(service.verifyWebhookSecret('wrong')).toBe(false);
    expect(service.verifyWebhookSecret(undefined)).toBe(false);
  });
});
