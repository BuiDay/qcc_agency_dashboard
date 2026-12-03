import { ForbiddenException } from '@nestjs/common';
import { AcceptanceStatus, DueDateChangeStatus, TaskStatusType, WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { Member } from '../src/members/schemas/member.schema';
import { NotificationsService } from '../src/notifications/notifications.service';
import { ProjectCyclesService } from '../src/projects/project-cycles.service';
import { ProjectDocument } from '../src/projects/schemas/project.schema';
import { ProjectsService } from '../src/projects/projects.service';
import { Activity } from '../src/tasks/schemas/activity.schema';
import { Task } from '../src/tasks/schemas/task.schema';
import { TasksService } from '../src/tasks/tasks.service';
import { TaskWorkflowService } from '../src/tasks/task-workflow.service';

/** Người phụ trách có quyền quản lý (Admin/Leader/giám sát) không được tự xoá trễ hạn task của mình */
describe('Không tự duyệt deadline task của chính mình', () => {
  const workspaceId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const taskId = new Types.ObjectId();
  const leaderId = new Types.ObjectId();
  const leader2Id = new Types.ObjectId();
  const supervisorId = new Types.ObjectId();
  const otherAdminId = new Types.ObjectId();
  const oldDue = new Date('2026-12-01T05:00:00Z');
  const newDue = new Date('2026-12-05T05:00:00Z');
  const actorOf = (userId: Types.ObjectId, role: WorkspaceRole) => ({ userId: userId.toString(), memberId: 'm', workspaceId: workspaceId.toString(), role });

  function setup(opts: { ownerId: Types.ObjectId; leaderIds?: Types.ObjectId[]; supervisorIds?: Types.ObjectId[]; history?: unknown[]; acceptance?: AcceptanceStatus }) {
    const task = {
      _id: taskId, workspaceId, projectId, cycleId: new Types.ObjectId(), ownerId: opts.ownerId, collaboratorIds: [], title: 'Báo cáo tuần',
      statusType: TaskStatusType.InProgress, dueDate: oldDue, acceptance: { status: opts.acceptance ?? AcceptanceStatus.Accepted },
      revisionCount: 0, taskType: 'normal', dueDateHistory: opts.history ?? [],
      get: () => undefined,
    };
    const taskModel = {
      findOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(task) }),
      findOneAndUpdate: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(task) }),
    } as unknown as Model<Task>;
    const project = { _id: projectId, workspaceId, leaderIds: opts.leaderIds ?? [leaderId], supervisorIds: opts.supervisorIds ?? [], memberIds: [] } as unknown as ProjectDocument;
    const members = {
      find: jest.fn().mockReturnValue({ select: () => ({ lean: () => ({ exec: () => Promise.resolve([{ userId: otherAdminId }, { userId: supervisorId }]) }) }) }),
      countDocuments: jest.fn().mockResolvedValue(1),
    } as unknown as Model<Member>;
    const notifications = { createForUsers: jest.fn().mockResolvedValue([]) } as unknown as NotificationsService;
    const service = new TasksService(
      taskModel,
      { create: jest.fn().mockResolvedValue({}) } as unknown as Model<Activity>,
      members,
      new PolicyService(),
      new TaskWorkflowService(),
      { findActive: jest.fn().mockResolvedValue(project) } as unknown as ProjectsService,
      notifications,
      { assertTaskCycleActive: jest.fn(), assertTaskDatesWithinCycle: jest.fn() } as unknown as ProjectCyclesService,
    );
    return { service, taskModel, notifications };
  }

  it('Leader dời hạn task của chính mình → chỉ là yêu cầu chờ duyệt, bắt buộc lý do', async () => {
    const { service, taskModel } = setup({ ownerId: leaderId });
    await expect(service.reschedule(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), { dueDate: newDue })).rejects.toThrow();
    await service.reschedule(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), { dueDate: newDue, reason: 'Khách đổi lịch họp' });
    const update = (taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1];
    expect(update.$set).toBeUndefined();
    expect(update.$push.dueDateHistory.status).toBe(DueDateChangeStatus.Pending);
  });

  it('Admin là người phụ trách cũng phải xin; Leader duy nhất là người xin + không có giám sát → báo Admin khác', async () => {
    const { service, taskModel, notifications } = setup({ ownerId: leaderId });
    await service.reschedule(actorOf(leaderId, WorkspaceRole.Admin), taskId.toString(), { dueDate: newDue, reason: 'Bận việc khác' });
    expect((taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$push.dueDateHistory.status).toBe(DueDateChangeStatus.Pending);
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      expect.anything(), [otherAdminId, supervisorId], expect.anything(), 'task.reschedule_requested', expect.any(String), expect.any(String),
    );
  });

  it('không ai tự duyệt yêu cầu trên task của mình', async () => {
    const requestId = new Types.ObjectId();
    const history = [{ _id: requestId, status: DueDateChangeStatus.Pending, newDueDate: newDue, requestedBy: leaderId }];
    const { service } = setup({ ownerId: leaderId, history });
    await expect(service.reviewReschedule(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), requestId.toString(), { approved: true }))
      .rejects.toMatchObject({ response: expect.objectContaining({ message: 'RESCHEDULE_SELF_REVIEW' }) });
    // Leader khác của dự án thì duyệt được
    const ok = setup({ ownerId: leaderId, leaderIds: [leaderId, leader2Id], history });
    await ok.service.reviewReschedule(actorOf(leader2Id, WorkspaceRole.Leader), taskId.toString(), requestId.toString(), { approved: true });
    expect((ok.taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set.dueDate).toEqual(newDue);
  });

  describe('task quá hạn, người giám sát duy nhất chính là người phụ trách', () => {
    beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-03T03:00:00Z')));
    afterEach(() => jest.useRealTimers());
    const requestId = new Types.ObjectId();

    it('Leader duyệt → chờ Admin khác xác nhận; người giám sát (là người phụ trách) không tự xác nhận', async () => {
      const pending = [{ _id: requestId, status: DueDateChangeStatus.Pending, newDueDate: newDue, requestedBy: supervisorId }];
      const step1 = setup({ ownerId: supervisorId, supervisorIds: [supervisorId], history: pending });
      await step1.service.reviewReschedule(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), requestId.toString(), { approved: true });
      expect((step1.taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set['dueDateHistory.$.status']).toBe(DueDateChangeStatus.LeaderApproved);

      const waiting = [{ ...pending[0], status: DueDateChangeStatus.LeaderApproved }];
      const self = setup({ ownerId: supervisorId, supervisorIds: [supervisorId], history: waiting });
      await expect(self.service.reviewReschedule(actorOf(supervisorId, WorkspaceRole.Admin), taskId.toString(), requestId.toString(), { approved: true }))
        .rejects.toBeInstanceOf(ForbiddenException);

      const admin = setup({ ownerId: supervisorId, supervisorIds: [supervisorId], history: waiting });
      await admin.service.reviewReschedule(actorOf(otherAdminId, WorkspaceRole.Admin), taskId.toString(), requestId.toString(), { approved: true });
      expect((admin.taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set).toEqual(expect.objectContaining({
        dueDate: newDue, 'dueDateHistory.$.status': DueDateChangeStatus.Approved,
      }));
    });
  });

  it('sửa deadline trong form với task của chính mình đã nhận → bị chặn', async () => {
    const { service } = setup({ ownerId: leaderId });
    await expect(service.update(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), { dueDate: newDue }))
      .rejects.toMatchObject({ response: expect.objectContaining({ message: 'OWN_TASK_DUE_DATE_LOCKED' }) });
  });
});
