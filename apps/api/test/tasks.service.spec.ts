import { ConflictException } from '@nestjs/common';
import {
  AcceptanceStatus,
  TaskStatusType,
  WorkspaceRole,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../src/common/interfaces/actor.interface';
import { PolicyService } from '../src/common/policy/policy.service';
import { Member } from '../src/members/schemas/member.schema';
import { NotificationsService } from '../src/notifications/notifications.service';
import { ListTasksQueryDto } from '../src/tasks/dto/list-tasks-query.dto';
import { ProjectCyclesService } from '../src/projects/project-cycles.service';
import { ProjectDocument } from '../src/projects/schemas/project.schema';
import { ProjectsService } from '../src/projects/projects.service';
import { Activity } from '../src/tasks/schemas/activity.schema';
import { CreateTaskDto } from '../src/tasks/dto/create-task.dto';
import { Task } from '../src/tasks/schemas/task.schema';
import { TasksService } from '../src/tasks/tasks.service';
import { TaskWorkflowService } from '../src/tasks/task-workflow.service';

jest.mock('fractional-indexing', () => ({
  generateKeyBetween: jest.fn().mockReturnValue('a0'),
}));

describe('TasksService cycle requirement', () => {
  const workspaceId = new Types.ObjectId('507f1f77bcf86cd799439011');
  const projectId = new Types.ObjectId('507f1f77bcf86cd799439012');
  const leaderId = new Types.ObjectId('507f1f77bcf86cd799439013');
  const actor: Actor = {
    userId: leaderId.toString(),
    memberId: '507f1f77bcf86cd799439014',
    workspaceId: workspaceId.toString(),
    role: WorkspaceRole.Leader,
  };

  it('rejects task creation when the project has no active cycle', async () => {
    const project = {
      _id: projectId,
      workspaceId,
      leaderIds: [leaderId],
      memberIds: [],
    } as unknown as ProjectDocument;
    const taskModel = {
      create: jest.fn(),
    } as unknown as Model<Task>;
    const members = {
      countDocuments: jest.fn().mockResolvedValue(1),
    } as unknown as Model<Member>;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const projectCycles = {
      activeCycleId: jest.fn().mockResolvedValue(undefined),
    } as unknown as ProjectCyclesService;
    const service = new TasksService(
      taskModel,
      {} as Model<Activity>,
      members,
      new PolicyService(),
      new TaskWorkflowService(),
      projectsService,
      {} as NotificationsService,
      projectCycles,
    );
    const dto: CreateTaskDto = {
      title: 'Viết nội dung',
      projectId: projectId.toString(),
      ownerId: leaderId.toString(),
    };

    await expect(service.create(actor, dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(projectCycles.activeCycleId).toHaveBeenCalledWith(
      actor.workspaceId,
      projectId,
    );
    expect(taskModel.create).not.toHaveBeenCalled();
  });

  it('filters project tasks by the selected cycle', async () => {
    const cycleId = new Types.ObjectId('507f1f77bcf86cd799439015');
    const query = {
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    };
    const taskModel = {
      find: jest.fn().mockReturnValue(query),
    } as unknown as Model<Task>;
    const project = {
      _id: projectId,
      workspaceId,
      leaderIds: [leaderId],
    } as unknown as ProjectDocument;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const service = new TasksService(
      taskModel,
      {} as Model<Activity>,
      {} as Model<Member>,
      new PolicyService(),
      new TaskWorkflowService(),
      projectsService,
      {} as NotificationsService,
      {} as ProjectCyclesService,
    );
    const filters: ListTasksQueryDto = {
      projectId: projectId.toString(),
      cycleId: cycleId.toString(),
    };

    await service.list(actor, filters);

    expect(taskModel.find).toHaveBeenCalledWith({
      workspaceId,
      archived: { $ne: true },
      projectId,
      cycleId,
    });
  });

  it('lets the assigned leader accept a task using ObjectId workspace filters', async () => {
    const taskId = new Types.ObjectId('507f1f77bcf86cd799439019');
    const cycleId = new Types.ObjectId('507f1f77bcf86cd799439020');
    const task = {
      _id: taskId,
      workspaceId,
      projectId,
      cycleId,
      ownerId: leaderId,
      title: 'Viết nội dung',
      statusType: TaskStatusType.Todo,
      acceptance: { status: AcceptanceStatus.Pending },
      revisionCount: 0,
    };
    const updatedTask = {
      ...task,
      acceptance: {
        status: AcceptanceStatus.Accepted,
        at: expect.any(Date),
      },
    };
    const findQuery = {
      exec: jest.fn().mockResolvedValue(task),
    };
    const updateQuery = {
      exec: jest.fn().mockResolvedValue(updatedTask),
    };
    const taskModel = {
      findOne: jest.fn().mockReturnValue(findQuery),
      findOneAndUpdate: jest.fn().mockReturnValue(updateQuery),
    } as unknown as Model<Task>;
    const project = {
      _id: projectId,
      workspaceId,
      leaderIds: [leaderId],
      memberIds: [leaderId],
    } as unknown as ProjectDocument;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const projectCycles = {
      assertTaskCycleActive: jest.fn().mockResolvedValue(undefined),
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

    await service.accept(actor, taskId.toString());

    // Tiếp nhận → báo Leader dự án (không báo chính người bấm)
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      actor,
      [leaderId],
      expect.objectContaining({ taskId }),
      'task.accepted',
      'Task đã được tiếp nhận',
      expect.stringContaining('đã được người phụ trách tiếp nhận'),
    );

    expect(taskModel.findOne).toHaveBeenCalledWith({
      _id: taskId,
      workspaceId,
      archived: { $ne: true },
    });
    expect(taskModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: taskId,
        workspaceId,
        archived: { $ne: true },
      },
      {
        $set: {
          acceptance: expect.objectContaining({ status: AcceptanceStatus.Accepted }),
          // Task ở "Tiếp nhận công việc" tự chuyển sang "Đang thực hiện"
          statusType: TaskStatusType.InProgress,
          statusChangedAt: expect.any(Date),
        },
      },
      { new: true, runValidators: true },
    );
    expect(updatedTask.acceptance.status).toBe(AcceptanceStatus.Accepted);
  });

  it('notifies the assignee when a task is created', async () => {
    const assigneeId = new Types.ObjectId('507f1f77bcf86cd799439016');
    const cycleId = new Types.ObjectId('507f1f77bcf86cd799439017');
    const taskId = new Types.ObjectId('507f1f77bcf86cd799439018');
    const task = {
      _id: taskId,
      workspaceId,
      projectId,
      ownerId: assigneeId,
      title: 'Viết nội dung',
    };
    const positionQuery = {
      sort: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(null),
    };
    const taskModel = {
      findOne: jest.fn().mockReturnValue(positionQuery),
      create: jest.fn().mockResolvedValue(task),
    } as unknown as Model<Task>;
    const members = {
      countDocuments: jest.fn().mockResolvedValue(1),
    } as unknown as Model<Member>;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue({
        _id: projectId,
        workspaceId,
        leaderIds: [leaderId],
        memberIds: [assigneeId],
      }),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const projectCycles = {
      activeCycleId: jest.fn().mockResolvedValue(cycleId),
      assertTaskDatesWithinCycle: jest.fn().mockResolvedValue(undefined),
    } as unknown as ProjectCyclesService;
    const notifications = {
      createForUsers: jest.fn().mockResolvedValue([]),
    } as unknown as NotificationsService;
    const service = new TasksService(
      taskModel,
      { create: jest.fn().mockResolvedValue({}) } as unknown as Model<Activity>,
      members,
      new PolicyService(),
      new TaskWorkflowService(),
      projectsService,
      notifications,
      projectCycles,
    );

    await service.create(actor, {
      title: task.title,
      projectId: projectId.toString(),
      ownerId: assigneeId.toString(),
    });

    expect(taskModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId,
        projectId,
        cycleId,
        archived: false,
      }),
    );
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      actor,
      [assigneeId],
      { taskId, projectId },
      'task.created',
      'Bạn được giao task mới',
      '"Viết nội dung". Mở task để tiếp nhận hoặc báo bận.',
      // Tin Zalo dạng thẻ chi tiết: người giao = người tạo task
      expect.objectContaining({ title: 'Viết nội dung', ownerId: assigneeId, actorId: actor.userId, hint: expect.stringContaining('Tiếp nhận') }),
    );
  });

  describe('previousTaskId (chuỗi Brief → Design)', () => {
    const designerId = new Types.ObjectId('507f1f77bcf86cd799439021');
    const cycleId = new Types.ObjectId('507f1f77bcf86cd799439022');
    const briefTaskId = new Types.ObjectId('507f1f77bcf86cd799439023');

    const setup = (previousExists: boolean) => {
      const positionQuery = {
        sort: jest.fn().mockReturnThis(),
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(null),
      };
      const taskModel = {
        findOne: jest.fn().mockReturnValue(positionQuery),
        exists: jest.fn().mockResolvedValue(previousExists ? { _id: briefTaskId } : null),
        create: jest.fn().mockImplementation(async (data) => ({
          _id: new Types.ObjectId(),
          ...data,
        })),
      } as unknown as Model<Task>;
      const service = new TasksService(
        taskModel,
        { create: jest.fn().mockResolvedValue({}) } as unknown as Model<Activity>,
        { countDocuments: jest.fn().mockResolvedValue(1) } as unknown as Model<Member>,
        new PolicyService(),
        new TaskWorkflowService(),
        {
          findActive: jest.fn().mockResolvedValue({
            _id: projectId,
            workspaceId,
            leaderIds: [leaderId],
            memberIds: [designerId],
          }),
          resource: jest.fn().mockReturnValue({
            workspaceId: workspaceId.toString(),
            projectLeaderIds: [leaderId.toString()],
          }),
        } as unknown as ProjectsService,
        { createForUsers: jest.fn().mockResolvedValue([]) } as unknown as NotificationsService,
        {
          activeCycleId: jest.fn().mockResolvedValue(cycleId),
          assertTaskDatesWithinCycle: jest.fn().mockResolvedValue(undefined),
        } as unknown as ProjectCyclesService,
      );
      return { service, taskModel };
    };

    const dto = {
      title: 'Thiết kế ảnh bài X',
      projectId: projectId.toString(),
      ownerId: designerId.toString(),
      previousTaskId: briefTaskId.toString(),
    };

    it('lưu liên kết tới task trước cùng dự án', async () => {
      const { service, taskModel } = setup(true);
      await service.create(actor, dto);
      expect(taskModel.exists).toHaveBeenCalledWith({
        _id: briefTaskId,
        workspaceId,
        projectId,
        archived: { $ne: true },
      });
      expect(taskModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ previousTaskId: briefTaskId, statusType: TaskStatusType.Todo }),
      );
    });

    it('từ chối task trước không thuộc dự án hoặc đã lưu trữ', async () => {
      const { service, taskModel } = setup(false);
      await expect(service.create(actor, dto)).rejects.toThrow('VALIDATION_FAILED');
      expect(taskModel.create).not.toHaveBeenCalled();
    });
  });
});
