import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { AcceptanceStatus, DueDateChangeSource, DueDateChangeStatus, TaskReviewResult, TaskStatusType, WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../src/common/interfaces/actor.interface';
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

describe('TasksService.reschedule (dời deadline)', () => {
  const workspaceId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const leaderId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const creatorId = new Types.ObjectId();
  const supervisorId = new Types.ObjectId();
  const taskId = new Types.ObjectId();
  const oldDue = new Date('2026-12-01T05:00:00Z');
  const newDue = new Date('2026-12-05T05:00:00Z');
  // Cố định "hôm nay" trước deadline cũ (01/12) để test không phụ thuộc ngày chạy; nhóm "quá hạn" tự đặt ngày riêng
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-11-25T03:00:00Z')));
  afterEach(() => jest.useRealTimers());
  const actorOf = (userId: Types.ObjectId, role = WorkspaceRole.Designer): Actor => ({
    userId: userId.toString(),
    memberId: new Types.ObjectId().toString(),
    workspaceId: workspaceId.toString(),
    role,
  });

  function setup(acceptance: AcceptanceStatus, statusType = TaskStatusType.Todo, dueDateHistory: unknown[] = [], supervisorIds = [supervisorId]) {
    const task = {
      _id: taskId, workspaceId, projectId, cycleId: new Types.ObjectId(), ownerId, createdBy: creatorId,
      collaboratorIds: [], title: 'Banner tháng 12', statusType, dueDate: oldDue,
      acceptance: { status: acceptance }, revisionCount: 0, taskType: 'normal', dueDateHistory,
    };
    const taskModel = {
      findOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(task) }),
      findOneAndUpdate: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(task) }),
    } as unknown as Model<Task>;
    const project = { _id: projectId, workspaceId, leaderIds: [leaderId], supervisorIds, memberIds: [ownerId] } as unknown as ProjectDocument;
    const projectsService = { findActive: jest.fn().mockResolvedValue(project) } as unknown as ProjectsService;
    const projectCycles = {
      assertTaskCycleActive: jest.fn().mockResolvedValue(undefined),
      assertTaskDatesWithinCycle: jest.fn().mockResolvedValue(undefined),
    } as unknown as ProjectCyclesService;
    const notifications = { createForUsers: jest.fn().mockResolvedValue([]) } as unknown as NotificationsService;
    const service = new TasksService(
      taskModel,
      { create: jest.fn().mockResolvedValue({}) } as unknown as Model<Activity>,
      {} as Model<Member>,
      new PolicyService(),
      new TaskWorkflowService(),
      projectsService,
      notifications,
      projectCycles,
    );
    return { service, taskModel, notifications, projectCycles };
  }

  it('người thực hiện xin dời: deadline giữ nguyên, tạo yêu cầu chờ duyệt, báo Leader + người giám sát + người giao việc', async () => {
    const { service, taskModel, notifications, projectCycles } = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress);
    await service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue, reason: 'Chờ ảnh từ khách' });

    expect(projectCycles.assertTaskDatesWithinCycle).toHaveBeenCalled();
    expect(taskModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      {
        $push: {
          dueDateHistory: expect.objectContaining({
            previousDueDate: oldDue, newDueDate: newDue, reason: 'Chờ ảnh từ khách',
            source: DueDateChangeSource.Reschedule, status: DueDateChangeStatus.Pending,
          }),
        },
      },
      expect.anything(),
    );
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      expect.anything(), [leaderId, supervisorId, creatorId], expect.anything(), 'task.reschedule_requested',
      'Xin dời deadline – cần duyệt', expect.stringContaining('Chờ ảnh từ khách'),
    );
  });

  it('người thực hiện phải nhập lý do; đang có yêu cầu chờ duyệt thì không gửi thêm', async () => {
    const { service } = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress);
    await expect(service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue })).rejects.toBeInstanceOf(BadRequestException);
    const pending = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress, [
      { _id: new Types.ObjectId(), status: DueDateChangeStatus.Pending, newDueDate: newDue, requestedBy: ownerId },
    ]);
    await expect(pending.service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue, reason: 'x' }))
      .rejects.toMatchObject({ response: expect.objectContaining({ message: 'TASK_RESCHEDULE_PENDING' }) });
  });

  it('nhận việc kèm xin dời: tiếp nhận ngay, deadline chờ duyệt', async () => {
    const { service, taskModel } = setup(AcceptanceStatus.Pending);
    await service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue, reason: 'Đang dở task khác', accept: true });
    const update = (taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1];
    expect(update.$set).toEqual(expect.objectContaining({
      acceptance: expect.objectContaining({ status: AcceptanceStatus.Accepted }),
      statusType: TaskStatusType.InProgress,
    }));
    expect(update.$set.dueDate).toBeUndefined();
    expect(update.$push.dueDateHistory).toEqual(expect.objectContaining({
      source: DueDateChangeSource.AcceptWithNewDate, status: DueDateChangeStatus.Pending,
    }));
  });

  it('Leader dời hạn task bị báo bận → đổi ngay, giao lại (chờ tiếp nhận) và báo người thực hiện', async () => {
    const { service, taskModel, notifications } = setup(AcceptanceStatus.Declined);
    await service.reschedule(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), { dueDate: newDue });
    expect(taskModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: { dueDate: newDue, acceptance: { status: AcceptanceStatus.Pending } },
        $push: { dueDateHistory: expect.objectContaining({ status: DueDateChangeStatus.Approved }) },
      }),
      expect.anything(),
    );
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      expect.anything(), [ownerId], expect.anything(), 'task.rescheduled',
      'Deadline đã dời – vui lòng tiếp nhận lại', expect.any(String),
    );
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      expect.anything(), [supervisorId], expect.anything(), 'task.rescheduled',
      'Deadline đã dời & giao lại', expect.any(String),
    );
  });

  it('Leader duyệt yêu cầu → đổi deadline; từ chối → giữ hạn cũ; người thực hiện được báo', async () => {
    const requestId = new Types.ObjectId();
    const history = [{ _id: requestId, status: DueDateChangeStatus.Pending, newDueDate: newDue, requestedBy: ownerId }];
    const approve = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress, history);
    await approve.service.reviewReschedule(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), requestId.toString(), { approved: true });
    const set = (approve.taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set;
    expect(set).toEqual(expect.objectContaining({ dueDate: newDue, 'dueDateHistory.$.status': DueDateChangeStatus.Approved }));
    expect(approve.notifications.createForUsers).toHaveBeenCalledWith(
      expect.anything(), [ownerId], expect.anything(), 'task.reschedule_reviewed', 'Đã duyệt dời deadline', expect.any(String),
    );
    expect(approve.notifications.createForUsers).toHaveBeenCalledWith(
      // Leader (người duyệt – hệ thống tự bỏ người thao tác) + người giám sát nắm kết quả
      expect.anything(), [leaderId, supervisorId], expect.anything(), 'task.reschedule_reviewed',
      'Yêu cầu dời deadline đã được duyệt', expect.stringContaining('không tính trễ'),
    );

    const reject = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress, history);
    await reject.service.reviewReschedule(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), requestId.toString(), { approved: false, note: 'Không hợp lý' });
    const rejectSet = (reject.taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set;
    expect(rejectSet.dueDate).toBeUndefined();
    expect(rejectSet['dueDateHistory.$.status']).toBe(DueDateChangeStatus.Rejected);

    // Người thực hiện không tự duyệt được
    const self = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress, history);
    await expect(self.service.reviewReschedule(actorOf(ownerId), taskId.toString(), requestId.toString(), { approved: true })).rejects.toThrow();
  });

  it('báo bận → Leader + người giám sát + người giao việc', async () => {
    const { service, notifications } = setup(AcceptanceStatus.Pending);
    await service.decline(actorOf(ownerId), taskId.toString(), 'Đang làm 3 video gấp');
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      expect.anything(), [leaderId, supervisorId, creatorId], expect.anything(), 'task.declined',
      'Task bị báo bận – cần dời deadline hoặc giao lại', expect.stringContaining('Đang làm 3 video gấp'),
    );
  });

  it('không dời hạn task đã hoàn thành; người ngoài task không được dời', async () => {
    const done = setup(AcceptanceStatus.Accepted, TaskStatusType.Done);
    await expect(done.service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue, reason: 'x' })).rejects.toBeInstanceOf(ConflictException);
    const other = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress);
    await expect(other.service.reschedule(actorOf(new Types.ObjectId()), taskId.toString(), { dueDate: newDue, reason: 'x' })).rejects.toThrow();
  });

  describe('task đã quá hạn – cần người giám sát xác nhận', () => {
    // Hôm nay 03/12, deadline cũ 01/12 → đã quá hạn
    beforeEach(() => jest.useFakeTimers().setSystemTime(new Date('2026-12-03T03:00:00Z')));
    afterEach(() => jest.useRealTimers());
    const requestId = new Types.ObjectId();
    const pending = () => [{ _id: requestId, status: DueDateChangeStatus.Pending, newDueDate: newDue, requestedBy: ownerId, reason: 'Khách gửi file trễ' }];
    const leaderApproved = () => [{ ...pending()[0], status: DueDateChangeStatus.LeaderApproved }];
    const supervisor = () => actorOf(supervisorId, WorkspaceRole.Admin);
    const leader = () => actorOf(leaderId, WorkspaceRole.Leader);

    it('Leader duyệt → chờ giám sát: deadline chưa đổi, báo người giám sát', async () => {
      const { service, taskModel, notifications } = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress, pending());
      await service.reviewReschedule(leader(), taskId.toString(), requestId.toString(), { approved: true });
      const set = (taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set;
      expect(set['dueDateHistory.$.status']).toBe(DueDateChangeStatus.LeaderApproved);
      expect(set.dueDate).toBeUndefined();
      expect(notifications.createForUsers).toHaveBeenCalledWith(
        expect.anything(), [supervisorId], expect.anything(), 'task.reschedule_needs_supervisor',
        'Cần người giám sát xác nhận dời deadline', expect.stringContaining('vẫn tính trễ'),
      );
    });

    it('chỉ người giám sát xác nhận bước cuối → đổi deadline', async () => {
      const blocked = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress, leaderApproved());
      await expect(blocked.service.reviewReschedule(leader(), taskId.toString(), requestId.toString(), { approved: true }))
        .rejects.toBeInstanceOf(ForbiddenException);

      const ok = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress, leaderApproved());
      await ok.service.reviewReschedule(supervisor(), taskId.toString(), requestId.toString(), { approved: true });
      const set = (ok.taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set;
      expect(set).toEqual(expect.objectContaining({ dueDate: newDue, 'dueDateHistory.$.status': DueDateChangeStatus.Approved }));
      // Người xin + Leader đều được báo kết quả
      expect(ok.notifications.createForUsers).toHaveBeenCalledWith(
        expect.anything(), [ownerId], expect.anything(), 'task.reschedule_reviewed', 'Đã duyệt dời deadline', expect.any(String),
      );
      expect(ok.notifications.createForUsers).toHaveBeenCalledWith(
        expect.anything(), [leaderId, supervisorId], expect.anything(), 'task.reschedule_reviewed', 'Yêu cầu dời deadline đã được duyệt', expect.any(String),
      );
    });

    it('Leader tự dời hạn task quá hạn → chờ giám sát; sửa hạn trong form bị chặn', async () => {
      const { service, taskModel } = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress);
      await service.reschedule(leader(), taskId.toString(), { dueDate: newDue });
      const update = (taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1];
      expect(update.$set).toBeUndefined();
      expect(update.$push.dueDateHistory).toEqual(expect.objectContaining({ status: DueDateChangeStatus.LeaderApproved }));

      const edit = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress);
      await expect(edit.service.update(leader(), taskId.toString(), { dueDate: newDue })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('dự án không có người giám sát → Leader duyệt là xong', async () => {
      const { service, taskModel } = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress, pending(), []);
      await service.reviewReschedule(leader(), taskId.toString(), requestId.toString(), { approved: true });
      const set = (taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set;
      expect(set).toEqual(expect.objectContaining({ dueDate: newDue, 'dueDateHistory.$.status': DueDateChangeStatus.Approved }));
    });

    it('task bị báo bận: Leader dời & giao lại ngay, không cần giám sát', async () => {
      const { service, taskModel } = setup(AcceptanceStatus.Declined);
      await service.reschedule(leader(), taskId.toString(), { dueDate: newDue });
      expect((taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set).toEqual({ dueDate: newDue, acceptance: { status: AcceptanceStatus.Pending } });
    });
  });

  describe('xác nhận đã air', () => {
    it('chỉ lịch lên bài đã Hoàn thành mới xác nhận được; báo Leader', async () => {
      const notDone = setup(AcceptanceStatus.Accepted, TaskStatusType.ClientReview);
      const draftTask = (await (notDone.taskModel.findOne as jest.Mock)().exec());
      Object.assign(draftTask, { taskType: 'publication', contentType: 'video' });
      await expect(notDone.service.markAired(actorOf(ownerId), taskId.toString(), { aired: true })).rejects.toBeInstanceOf(ConflictException);

      const done = setup(AcceptanceStatus.Accepted, TaskStatusType.Done);
      Object.assign(await (done.taskModel.findOne as jest.Mock)().exec(), { taskType: 'publication', contentType: 'video' });
      await done.service.markAired(actorOf(ownerId), taskId.toString(), { aired: true, url: 'https://facebook.com/p/1' });
      expect((done.taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set).toEqual(
        expect.objectContaining({ airedAt: expect.any(Date), airedBy: ownerId, airedUrl: 'https://facebook.com/p/1' }),
      );
      expect(done.notifications.createForUsers).toHaveBeenCalledWith(
        expect.anything(), [leaderId], expect.anything(), 'task.aired', 'Bài đã air · Video', expect.stringContaining('facebook.com'),
      );
    });

    it('người ngoài task không xác nhận được', async () => {
      const done = setup(AcceptanceStatus.Accepted, TaskStatusType.Done);
      Object.assign(await (done.taskModel.findOne as jest.Mock)().exec(), { taskType: 'publication', contentType: 'post' });
      await expect(done.service.markAired(actorOf(new Types.ObjectId()), taskId.toString(), { aired: true })).rejects.toThrow();
    });
  });

  describe('các vòng duyệt & góp ý', () => {
    it('mỗi lần nộp duyệt lưu 1 vòng kèm ghi chú (không ghi đè vòng trước)', async () => {
      const { service, taskModel } = setup(AcceptanceStatus.Accepted, TaskStatusType.Revision);
      await service.submit(actorOf(ownerId), taskId.toString(), '  Đã sửa màu chữ theo góp ý  ');
      const update = (taskModel.findOneAndUpdate as jest.Mock).mock.calls[0][1];
      expect(update.$push.submissionHistory.$each).toEqual([
        { by: ownerId, note: 'Đã sửa màu chữ theo góp ý', at: expect.any(Date) },
      ]);
      expect(update.$set.statusType).toBe(TaskStatusType.InternalReview);
    });

    it('trả về chỉnh sửa bắt buộc có góp ý; duyệt đạt thì không bắt buộc', async () => {
      const { service } = setup(AcceptanceStatus.Accepted, TaskStatusType.InternalReview);
      const leader = actorOf(leaderId, WorkspaceRole.Leader);
      await expect(service.review(leader, taskId.toString(), { result: TaskReviewResult.RevisionRequired, note: '   ' }))
        .rejects.toMatchObject({ response: expect.objectContaining({ message: 'REVIEW_NOTE_REQUIRED' }) });
      await expect(service.clientReview(leader, taskId.toString(), { result: TaskReviewResult.RevisionRequired }))
        .rejects.toBeInstanceOf(BadRequestException);

      const ok = setup(AcceptanceStatus.Accepted, TaskStatusType.InternalReview);
      await ok.service.review(leader, taskId.toString(), { result: TaskReviewResult.Approved });
      expect(ok.taskModel.findOneAndUpdate).toHaveBeenCalled();
    });
  });
});
