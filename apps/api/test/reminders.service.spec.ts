import { AcceptanceStatus, TaskStatusType } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { NotificationsService } from '../src/notifications/notifications.service';
import { ProjectCycle } from '../src/projects/schemas/project-cycle.schema';
import { Project } from '../src/projects/schemas/project.schema';
import { ReminderLog } from '../src/reminders/reminder-log.schema';
import { RemindersService } from '../src/reminders/reminders.service';
import { Task } from '../src/tasks/schemas/task.schema';
import { User } from '../src/users/schemas/user.schema';
import { ZaloService } from '../src/zalo/zalo.service';

const chain = (value: unknown) => {
  const c = { select: () => c, lean: () => c, exec: () => Promise.resolve(value) };
  return c;
};

describe('RemindersService (nhắc việc tự động)', () => {
  const workspaceId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const cycleId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const leaderId = new Types.ObjectId();
  const supervisorId = new Types.ObjectId();
  const vn = (iso: string) => new Date(`${iso}+07:00`);
  const base = { workspaceId, projectId, cycleId, ownerId, statusType: TaskStatusType.InProgress, acceptance: { status: AcceptanceStatus.Accepted } };

  function build(tasks: unknown[]) {
    const keys = new Set<string>();
    const logs = {
      create: jest.fn(async ({ key }: { key: string }) => {
        if (keys.has(key)) throw new Error('duplicate');
        keys.add(key);
      }),
    };
    const notifications = { createSystem: jest.fn().mockResolvedValue([]) } as unknown as NotificationsService;
    const zalo = {
      linkedUserIds: jest.fn().mockResolvedValue([ownerId, leaderId]),
      sendToUser: jest.fn().mockResolvedValue(undefined),
    } as unknown as ZaloService;
    const service = new RemindersService(
      { find: jest.fn().mockReturnValue(chain(tasks)) } as unknown as Model<Task>,
      { find: jest.fn().mockReturnValue(chain([{ _id: projectId, leaderIds: [leaderId], supervisorIds: [supervisorId] }])) } as unknown as Model<Project>,
      { find: jest.fn().mockReturnValue(chain([{ _id: cycleId }])) } as unknown as Model<ProjectCycle>,
      { find: jest.fn().mockReturnValue(chain([{ _id: ownerId, name: 'Phạm Thu Hà' }, { _id: leaderId, name: 'Trần Minh Anh' }])) } as unknown as Model<User>,
      logs as unknown as Model<ReminderLog>,
      notifications,
      zalo,
    );
    return { service, notifications, zalo };
  }

  it('bản tin sáng: đếm việc hôm nay / quá hạn / chờ tiếp nhận / chờ duyệt; không có việc thì không gửi', async () => {
    const now = vn('2026-12-08T08:00:00');
    const { service, zalo } = build([
      { ...base, _id: new Types.ObjectId(), title: 'A', dueDate: vn('2026-12-08T12:00:00') },
      { ...base, _id: new Types.ObjectId(), title: 'B', dueDate: vn('2026-12-05T12:00:00') },
      { ...base, _id: new Types.ObjectId(), title: 'C', acceptance: { status: AcceptanceStatus.Pending } },
      // Chờ duyệt, không chọn người duyệt → Leader thấy
      { ...base, _id: new Types.ObjectId(), title: 'D', statusType: TaskStatusType.InternalReview, deliveredAt: now },
    ]);
    expect(await service.runMorningDigest(now)).toBe(2);
    expect(zalo.sendToUser).toHaveBeenCalledWith(workspaceId, ownerId, expect.stringMatching(/Chào Hà[\s\S]*1 việc đến hạn hôm nay[\s\S]*1 việc QUÁ HẠN[\s\S]*1 việc chờ bạn tiếp nhận/));
    expect(zalo.sendToUser).toHaveBeenCalledWith(workspaceId, leaderId, expect.stringContaining('1 bài chờ bạn duyệt'));
  });

  it('16:00 nhắc task đến hạn ngày mai chưa nộp – chỉ 1 lần', async () => {
    const now = vn('2026-12-08T16:00:00');
    const { service, notifications } = build([
      { ...base, _id: new Types.ObjectId(), title: 'Banner', dueDate: vn('2026-12-09T12:00:00') },
      { ...base, _id: new Types.ObjectId(), title: 'Đã nộp', dueDate: vn('2026-12-09T12:00:00'), deliveredAt: now },
    ]);
    expect(await service.runDueSoon(now)).toBe(1);
    expect(await service.runDueSoon(now)).toBe(0);
    expect(notifications.createSystem).toHaveBeenCalledWith(workspaceId, [ownerId], expect.objectContaining({ projectId }), 'task.due_soon', 'Ngày mai đến hạn', expect.stringContaining('Banner'));
  });

  it('quá hạn 1 ngày → Leader, 3 ngày → người giám sát; task báo bận bỏ qua', async () => {
    const now = vn('2026-12-08T09:00:00');
    const { service, notifications } = build([
      { ...base, _id: new Types.ObjectId(), title: 'Trễ 1', dueDate: vn('2026-12-07T12:00:00') },
      { ...base, _id: new Types.ObjectId(), title: 'Trễ 3', dueDate: vn('2026-12-05T12:00:00') },
      { ...base, _id: new Types.ObjectId(), title: 'Bận', dueDate: vn('2026-12-07T12:00:00'), acceptance: { status: AcceptanceStatus.Declined } },
    ]);
    expect(await service.runOverdueEscalation(now)).toBe(2);
    expect(notifications.createSystem).toHaveBeenCalledWith(workspaceId, [leaderId], expect.anything(), 'task.overdue_escalated', 'Task quá hạn 1 ngày', expect.stringContaining('Trễ 1'));
    expect(notifications.createSystem).toHaveBeenCalledWith(workspaceId, [supervisorId], expect.anything(), 'task.overdue_escalated', 'Task quá hạn 3 ngày', expect.stringContaining('Trễ 3'));
  });

  it('chưa tiếp nhận: 4h nhắc người phụ trách, 24h báo Leader; ngoài giờ làm việc không gửi', async () => {
    const pending = { ...base, acceptance: { status: AcceptanceStatus.Pending } };
    const tasks = [
      { ...pending, _id: new Types.ObjectId(), title: 'Giao 5 giờ', assignedAt: vn('2026-12-08T05:00:00') },
      { ...pending, _id: new Types.ObjectId(), title: 'Giao hôm qua', assignedAt: vn('2026-12-07T09:00:00') },
      { ...pending, _id: new Types.ObjectId(), title: 'Mới giao', assignedAt: vn('2026-12-08T09:30:00') },
    ];
    const night = build(tasks);
    expect(await night.service.runAcceptanceReminders(vn('2026-12-08T22:00:00'))).toBe(0);

    const { service, notifications } = build(tasks);
    // "Giao 5 giờ": 4h; "Giao hôm qua": 4h + 24h
    expect(await service.runAcceptanceReminders(vn('2026-12-08T10:00:00'))).toBe(3);
    expect(notifications.createSystem).toHaveBeenCalledWith(workspaceId, [leaderId], expect.anything(), 'task.acceptance_overdue', expect.any(String), expect.stringContaining('Giao hôm qua'));
    expect(await service.runAcceptanceReminders(vn('2026-12-08T10:30:00'))).toBe(0);
  });
});
