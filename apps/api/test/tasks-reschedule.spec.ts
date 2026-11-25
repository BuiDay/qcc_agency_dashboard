import { BadRequestException, ConflictException } from '@nestjs/common';
import { AcceptanceStatus, DueDateChangeSource, TaskStatusType, WorkspaceRole } from '@qcc/shared';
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
  const taskId = new Types.ObjectId();
  const oldDue = new Date('2026-12-01T05:00:00Z');
  const newDue = new Date('2026-12-05T05:00:00Z');
  const actorOf = (userId: Types.ObjectId, role = WorkspaceRole.Designer): Actor => ({
    userId: userId.toString(),
    memberId: new Types.ObjectId().toString(),
    workspaceId: workspaceId.toString(),
    role,
  });

  function setup(acceptance: AcceptanceStatus, statusType = TaskStatusType.Todo) {
    const task = {
      _id: taskId, workspaceId, projectId, cycleId: new Types.ObjectId(), ownerId, createdBy: creatorId,
      collaboratorIds: [], title: 'Banner tháng 12', statusType, dueDate: oldDue,
      acceptance: { status: acceptance }, revisionCount: 0, taskType: 'normal',
    };
    const taskModel = {
      findOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(task) }),
      findOneAndUpdate: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(task) }),
    } as unknown as Model<Task>;
    const project = { _id: projectId, workspaceId, leaderIds: [leaderId], memberIds: [ownerId] } as unknown as ProjectDocument;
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

  it('người thực hiện dời hạn: ghi lịch sử + báo Leader và người giao việc', async () => {
    const { service, taskModel, notifications, projectCycles } = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress);
    await service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue, reason: 'Chờ ảnh từ khách' });

    expect(projectCycles.assertTaskDatesWithinCycle).toHaveBeenCalled();
    expect(taskModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      {
        $set: { dueDate: newDue },
        $push: {
          dueDateHistory: expect.objectContaining({
            previousDueDate: oldDue, newDueDate: newDue, reason: 'Chờ ảnh từ khách', source: DueDateChangeSource.Reschedule,
          }),
        },
      },
      expect.anything(),
    );
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      expect.anything(), [leaderId, creatorId], expect.anything(), 'task.rescheduled',
      'Người thực hiện dời deadline', expect.stringContaining('Chờ ảnh từ khách'),
    );
  });

  it('người thực hiện phải nhập lý do', async () => {
    const { service } = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress);
    await expect(service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('nhận việc kèm dời deadline: tiếp nhận + sang Đang thực hiện', async () => {
    const { service, taskModel } = setup(AcceptanceStatus.Pending);
    await service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue, reason: 'Đang dở task khác', accept: true });
    expect(taskModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        $set: expect.objectContaining({
          dueDate: newDue,
          acceptance: expect.objectContaining({ status: AcceptanceStatus.Accepted }),
          statusType: TaskStatusType.InProgress,
        }),
        $push: { dueDateHistory: expect.objectContaining({ source: DueDateChangeSource.AcceptWithNewDate }) },
      }),
      expect.anything(),
    );
  });

  it('Leader dời hạn task bị báo bận → giao lại (chờ tiếp nhận) và báo người thực hiện', async () => {
    const { service, taskModel, notifications } = setup(AcceptanceStatus.Declined);
    await service.reschedule(actorOf(leaderId, WorkspaceRole.Leader), taskId.toString(), { dueDate: newDue });
    expect(taskModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ $set: { dueDate: newDue, acceptance: { status: AcceptanceStatus.Pending } } }),
      expect.anything(),
    );
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      expect.anything(), [ownerId], expect.anything(), 'task.rescheduled',
      'Deadline đã dời – vui lòng tiếp nhận lại', expect.any(String),
    );
  });

  it('không dời hạn task đã hoàn thành; người ngoài task không được dời', async () => {
    const done = setup(AcceptanceStatus.Accepted, TaskStatusType.Done);
    await expect(done.service.reschedule(actorOf(ownerId), taskId.toString(), { dueDate: newDue, reason: 'x' })).rejects.toBeInstanceOf(ConflictException);
    const other = setup(AcceptanceStatus.Accepted, TaskStatusType.InProgress);
    await expect(other.service.reschedule(actorOf(new Types.ObjectId()), taskId.toString(), { dueDate: newDue, reason: 'x' })).rejects.toThrow();
  });
});
