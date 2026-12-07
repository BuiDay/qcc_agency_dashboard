import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import {
  ContentType,
  CycleDelayStatus,
  CycleKpiStatus,
  ProjectCycleStatus,
  TaskStatusType,
  WorkspaceRole,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../src/common/interfaces/actor.interface';
import { PolicyService } from '../src/common/policy/policy.service';
import { Member } from '../src/members/schemas/member.schema';
import { Activity } from '../src/tasks/schemas/activity.schema';
import { NotificationsService } from '../src/notifications/notifications.service';
import { ProjectCyclesService } from '../src/projects/project-cycles.service';
import { ProjectCycle, ProjectCycleDocument } from '../src/projects/schemas/project-cycle.schema';
import { ProjectDocument } from '../src/projects/schemas/project.schema';
import { ProjectsService } from '../src/projects/projects.service';
import { Task } from '../src/tasks/schemas/task.schema';

jest.mock('fractional-indexing', () => ({
  generateKeyBetween: (after: string | null) => `${after ?? 'a'}a`,
}));

describe('ProjectCyclesService', () => {
  const workspaceId = new Types.ObjectId('507f1f77bcf86cd799439011');
  const projectId = new Types.ObjectId('507f1f77bcf86cd799439012');
  const leaderId = new Types.ObjectId('507f1f77bcf86cd799439013');
  const cycleId = new Types.ObjectId('507f1f77bcf86cd799439014');
  const actor: Actor = {
    userId: leaderId.toString(),
    memberId: '507f1f77bcf86cd799439015',
    workspaceId: workspaceId.toString(),
    role: WorkspaceRole.Leader,
  };
  const project = {
    _id: projectId,
    workspaceId,
    leaderIds: [leaderId],
    memberIds: [],
  } as unknown as ProjectDocument;

  it('chọn đợt active mới nhất nhất quán khi tạo task', async () => {
    const query = {
      sort: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue({ _id: cycleId }),
    };
    const cycles = {
      findOne: jest.fn().mockReturnValue(query),
    } as unknown as Model<ProjectCycle>;
    const service = new ProjectCyclesService(
      cycles,
      {} as Model<Task>,
      {} as Model<Activity>,
      {} as Model<Member>,
      {} as ProjectsService,
      new PolicyService(),
      {} as NotificationsService,
    );

    await expect(service.activeCycleId(actor.workspaceId, projectId)).resolves.toBe(
      cycleId,
    );
    expect(query.sort).toHaveBeenCalledWith({ sequence: -1 });
  });

  function makeService(input: {
    cycle?: Partial<ProjectCycleDocument>;
    tasks?: unknown[];
    updatedCycle?: unknown;
    /** Kết quả gom task lịch lên bài theo loại nội dung (KPI) */
    kpiCounts?: unknown[];
    project?: ProjectDocument;
  }) {
    const cycle = {
      _id: cycleId,
      workspaceId,
      projectId,
      name: 'Tháng 11',
      status: ProjectCycleStatus.Active,
      acceptanceDueDate: new Date(Date.now() - 60_000),
      delayRequests: [],
      ...input.cycle,
    } as ProjectCycleDocument;
    const updateQuery = {
      exec: jest.fn().mockResolvedValue(input.updatedCycle ?? cycle),
    };
    const taskQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(input.tasks ?? []),
    };
    const cycles = {
      findOne: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue(cycle),
      }),
      findOneAndUpdate: jest.fn().mockReturnValue(updateQuery),
    } as unknown as Model<ProjectCycle>;
    const tasks = {
      find: jest.fn().mockReturnValue(taskQuery),
      aggregate: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(input.kpiCounts ?? []) }),
    } as unknown as Model<Task>;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(input.project ?? project),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const notifications = {
      createForUsers: jest.fn().mockResolvedValue([]),
    } as unknown as NotificationsService;
    const service = new ProjectCyclesService(
      cycles,
      tasks,
      {} as Model<Activity>,
      {} as Model<Member>,
      projectsService,
      new PolicyService(),
      notifications,
    );
    return { service, cycles, tasks, taskQuery, updateQuery, notifications };
  }

  it('blocks nghiệm thu khi còn task chưa hoàn thành', async () => {
    const { service, cycles } = makeService({
      tasks: [
        {
          statusType: TaskStatusType.InProgress,
          ownerId: leaderId,
        },
      ],
    });

    await expect(
      service.accept(actor, projectId.toString(), cycleId.toString(), {}),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(cycles.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('chỉ chấp nhận hạn task và ngày air nằm trong ngày của chu kỳ', async () => {
    const { service } = makeService({
      cycle: {
        startDate: new Date('2026-11-01T00:00:00.000Z'),
        acceptanceDueDate: new Date('2026-11-30T00:00:00.000Z'),
      },
    });

    await expect(
      service.assertTaskDatesWithinCycle(
        actor.workspaceId,
        projectId,
        cycleId,
        { dueDate: new Date('2026-10-31T16:00:00.000Z') },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.assertTaskDatesWithinCycle(
        actor.workspaceId,
        projectId,
        cycleId,
        { airAt: new Date('2026-11-30T16:59:59.000Z') },
      ),
    ).resolves.toBeUndefined();
  });

  it('tạo đợt mới tự giao task báo cáo thứ Hai và báo cáo tổng kết', async () => {
    const createdCycle = jest.fn((input: Record<string, unknown>) => input);
    const sequenceQuery = {
      sort: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(null),
    };
    const reportQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    };
    const positionQuery = {
      sort: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(null),
    };
    const createdTasks: Record<string, unknown>[] = [];
    const cycles = {
      exists: jest.fn().mockResolvedValue(null),
      findOne: jest.fn().mockReturnValue(sequenceQuery),
      create: jest.fn().mockImplementation(createdCycle),
    } as unknown as Model<ProjectCycle>;
    const tasks = {
      find: jest.fn().mockReturnValue(reportQuery),
      findOne: jest.fn().mockReturnValue(positionQuery),
      create: jest.fn().mockImplementation((task: Record<string, unknown>) => {
        const created = { ...task, _id: new Types.ObjectId() };
        createdTasks.push(created);
        return created;
      }),
    } as unknown as Model<Task>;
    const activities = {
      insertMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({}),
    } as unknown as Model<Activity>;
    const notifications = {
      createForUsers: jest.fn().mockResolvedValue([]),
    } as unknown as NotificationsService;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const service = new ProjectCyclesService(
      cycles,
      tasks,
      activities,
      {} as Model<Member>,
      projectsService,
      new PolicyService(),
      notifications,
    );

    await service.create(actor, projectId.toString(), {
      name: 'Tháng 11',
      startDate: new Date('2026-11-01T00:00:00.000Z'),
      acceptanceDueDate: new Date('2026-11-30T00:00:00.000Z'),
    });

    expect(createdTasks).toHaveLength(6);
    expect(createdTasks.filter((task) =>
      String(task.title).startsWith('Báo cáo tiến độ công việc'),
    )).toHaveLength(5);
    expect(createdTasks.filter((task) =>
      String(task.title).startsWith('Báo cáo tổng kết đợt'),
    )).toHaveLength(1);
    expect(createdTasks.every((task) =>
      (task.ownerId as Types.ObjectId).equals(leaderId),
    )).toBe(true);
    expect(createdTasks.map((task) => task.dueDate)).toContainEqual(
      new Date('2026-11-30T00:00:00.000Z'),
    );
    expect(notifications.createForUsers).toHaveBeenCalled();
  });

  it('bổ sung báo cáo thứ Hai và dời hạn báo cáo tổng khi gia hạn đợt', async () => {
    // Cố định "hôm nay" trước hạn mới (07/12) để test không hỏng theo ngày chạy
    jest.useFakeTimers().setSystemTime(new Date('2026-11-25T03:00:00Z'));
    const requestId = new Types.ObjectId();
    const cycle = {
      _id: cycleId,
      workspaceId,
      projectId,
      name: 'Tháng 11',
      status: ProjectCycleStatus.Active,
      startDate: new Date('2026-11-01T00:00:00.000Z'),
      acceptanceDueDate: new Date('2026-11-30T00:00:00.000Z'),
      delayRequests: [{ _id: requestId, status: CycleDelayStatus.Approved }],
    } as ProjectCycleDocument;
    const updatedCycle = {
      ...cycle,
      acceptanceDueDate: new Date('2026-12-07T00:00:00.000Z'),
    };
    const existingReports = [
      ...['02', '09', '16', '23', '30'].map((day) => ({
        title: `Báo cáo tiến độ công việc – Tháng 11 – ${day}/11/2026`,
        ownerId: leaderId,
        dueDate: new Date(`2026-11-${day}T00:00:00.000Z`),
      })),
      {
        title: 'Báo cáo tổng kết đợt – Tháng 11',
        ownerId: leaderId,
        dueDate: cycle.acceptanceDueDate,
      },
    ];
    const cycleQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(cycle),
    };
    const updateCycleQuery = {
      exec: jest.fn().mockResolvedValue(updatedCycle),
    };
    const reportsQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(existingReports),
    };
    const positionQuery = {
      sort: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(null),
    };
    const updatedReportQuery = {
      exec: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(),
        workspaceId,
        projectId,
        dueDate: updatedCycle.acceptanceDueDate,
      }),
    };
    const createdTasks: Record<string, unknown>[] = [];
    const cycles = {
      findOne: jest.fn().mockReturnValue(cycleQuery),
      findOneAndUpdate: jest.fn().mockReturnValue(updateCycleQuery),
    } as unknown as Model<ProjectCycle>;
    const tasks = {
      find: jest.fn().mockReturnValue(reportsQuery),
      findOne: jest.fn().mockReturnValue(positionQuery),
      findOneAndUpdate: jest.fn().mockReturnValue(updatedReportQuery),
      create: jest.fn().mockImplementation((task: Record<string, unknown>) => {
        const created = { ...task, _id: new Types.ObjectId() };
        createdTasks.push(created);
        return created;
      }),
    } as unknown as Model<Task>;
    const activities = {
      create: jest.fn().mockResolvedValue({}),
    } as unknown as Model<Activity>;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const notifications = {
      createForUsers: jest.fn().mockResolvedValue([]),
    } as unknown as NotificationsService;
    const service = new ProjectCyclesService(
      cycles,
      tasks,
      activities,
      {} as Model<Member>,
      projectsService,
      new PolicyService(),
      notifications,
    );

    await service.setAcceptanceDate(
      actor,
      projectId.toString(),
      cycleId.toString(),
      requestId.toString(),
      { acceptanceDueDate: updatedCycle.acceptanceDueDate },
    );

    expect(createdTasks).toHaveLength(1);
    expect(createdTasks[0]).toMatchObject({
      title: 'Báo cáo tiến độ công việc – Tháng 11 – 07/12/2026',
      dueDate: new Date('2026-12-07T00:00:00.000Z'),
    });
    expect(tasks.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Báo cáo tổng kết đợt – Tháng 11' }),
      { $set: { dueDate: updatedCycle.acceptanceDueDate } },
      { new: true },
    );
    expect(activities.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'task.updated' }),
    );
    jest.useRealTimers();
  });

  it('bổ sung task báo cáo còn thiếu khi đọc danh sách đợt active', async () => {
    const cycleQuery = {
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([{
        _id: cycleId,
        name: 'Tháng 11',
        status: ProjectCycleStatus.Active,
        startDate: new Date('2026-11-01T00:00:00.000Z'),
        acceptanceDueDate: new Date('2026-11-30T00:00:00.000Z'),
      }]),
    };
    const reportQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    };
    const positionQuery = {
      sort: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(null),
    };
    const createdTasks: Record<string, unknown>[] = [];
    const cycles = {
      find: jest.fn().mockReturnValue(cycleQuery),
    } as unknown as Model<ProjectCycle>;
    const tasks = {
      find: jest.fn().mockReturnValue(reportQuery),
      findOne: jest.fn().mockReturnValue(positionQuery),
      create: jest.fn().mockImplementation((task: Record<string, unknown>) => {
        const created = { ...task, _id: new Types.ObjectId() };
        createdTasks.push(created);
        return created;
      }),
    } as unknown as Model<Task>;
    const activities = {
      insertMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({}),
    } as unknown as Model<Activity>;
    const notifications = {
      createForUsers: jest.fn().mockResolvedValue([]),
    } as unknown as NotificationsService;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const service = new ProjectCyclesService(
      cycles,
      tasks,
      activities,
      {} as Model<Member>,
      projectsService,
      new PolicyService(),
      notifications,
    );

    await service.list(actor, projectId.toString());

    expect(createdTasks).toHaveLength(6);
  });

  it('chỉ trả snapshot báo cáo cho Admin khi đọc danh sách chu kỳ', async () => {
    const acceptedCycle = {
      _id: cycleId,
      workspaceId,
      projectId,
      name: 'Tháng 11',
      status: ProjectCycleStatus.Accepted,
      acceptedBy: leaderId,
      acceptanceNote: 'Đã nghiệm thu',
      reportSnapshot: {
        taskCount: 1,
        completedCount: 1,
        overdueCount: 0,
        statusCounts: [{ statusType: TaskStatusType.Done, count: 1 }],
        assigneeCounts: [{
          userId: leaderId,
          taskCount: 1,
          completedCount: 1,
        }],
      },
    };
    const query = {
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([acceptedCycle]),
    };
    const cycles = {
      find: jest.fn().mockReturnValue(query),
    } as unknown as Model<ProjectCycle>;
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      resource: jest.fn().mockReturnValue({
        workspaceId: workspaceId.toString(),
        projectLeaderIds: [leaderId.toString()],
      }),
    } as unknown as ProjectsService;
    const service = new ProjectCyclesService(
      cycles,
      {} as Model<Task>,
      {} as Model<Activity>,
      {} as Model<Member>,
      projectsService,
      new PolicyService(),
      {} as NotificationsService,
    );

    const leaderCycles = await service.list(actor, projectId.toString());
    const adminCycles = await service.list(
      { ...actor, role: WorkspaceRole.Admin },
      projectId.toString(),
    );

    expect(leaderCycles[0].reportSnapshot).toBeUndefined();
    expect(leaderCycles[0].acceptedBy).toBeUndefined();
    expect(leaderCycles[0].acceptanceNote).toBe('');
    expect(adminCycles[0].reportSnapshot).toEqual(acceptedCycle.reportSnapshot);
    expect(adminCycles[0].acceptanceNote).toBe('Đã nghiệm thu');
  });

  it('lưu snapshot bất biến khi tất cả task đã hoàn thành', async () => {
    const completedAt = new Date(Date.now() - 60_000);
    const { service, cycles } = makeService({
      tasks: [
        {
          statusType: TaskStatusType.Done,
          ownerId: leaderId,
          dueDate: new Date(Date.now() - 120_000),
          completedAt,
        },
      ],
    });

    await service.accept(actor, projectId.toString(), cycleId.toString(), {
      note: 'Đã nghiệm thu',
    });

    const update = (cycles.findOneAndUpdate as jest.Mock).mock.calls[0][1];
    expect(update.$set).toMatchObject({
      status: ProjectCycleStatus.Accepted,
      acceptanceNote: 'Đã nghiệm thu',
      reportSnapshot: {
        taskCount: 1,
        completedCount: 1,
        overdueCount: 1,
      },
    });
    expect(update.$set.reportSnapshot.assigneeCounts).toEqual([
      expect.objectContaining({
        userId: leaderId,
        taskCount: 1,
        completedCount: 1,
      }),
    ]);
  });

  it('không trả snapshot cho Leader ngay sau khi nghiệm thu', async () => {
    const { service } = makeService({
      tasks: [],
      updatedCycle: {
        status: ProjectCycleStatus.Accepted,
        acceptedBy: leaderId,
        acceptanceNote: 'Ghi chú nội bộ',
        reportSnapshot: {
          taskCount: 0,
          completedCount: 0,
          overdueCount: 0,
          statusCounts: [],
          assigneeCounts: [],
        },
      },
    });

    const result = await service.accept(
      actor,
      projectId.toString(),
      cycleId.toString(),
      { note: 'Ghi chú nội bộ' },
    );

    expect(result.reportSnapshot).toBeUndefined();
    expect(result.acceptedBy).toBeUndefined();
    expect(result.acceptanceNote).toBe('');
  });

  describe('KPI đợt (số post / video đã air)', () => {
    const supervisorId = new Types.ObjectId();
    const kpiTargets = [{ contentType: ContentType.Post, target: 3 }, { contentType: ContentType.Video, target: 2 }];
    const kpiCounts = [{ _id: ContentType.Post, planned: 4, aired: 3 }, { _id: ContentType.Video, planned: 2, aired: 1 }];
    const done = [{ statusType: TaskStatusType.Done, ownerId: leaderId }];

    it('nghiệm thu dự án có giám sát: chốt số liệu, chờ giám sát chốt KPI và báo người giám sát', async () => {
      const { service, cycles, notifications } = makeService({
        cycle: { kpiTargets } as Partial<ProjectCycleDocument>,
        tasks: done,
        kpiCounts,
        project: { ...project, supervisorIds: [supervisorId] } as unknown as ProjectDocument,
      });
      await service.accept(actor, projectId.toString(), cycleId.toString(), {});
      const set = (cycles.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set;
      expect(set.kpiResult).toEqual(expect.objectContaining({
        achieved: false,
        status: CycleKpiStatus.AwaitingConfirm,
        items: [
          { contentType: ContentType.Post, target: 3, planned: 4, aired: 3 },
          { contentType: ContentType.Video, target: 2, planned: 2, aired: 1 },
        ],
      }));
      expect(notifications.createForUsers).toHaveBeenCalledWith(
        actor, [supervisorId], expect.anything(), 'project_cycle.kpi_confirm_requested', 'Cần chốt KPI đợt',
        expect.stringContaining('3/3 post, 1/2 video – CHƯA đạt KPI'),
      );
    });

    it('dự án không có giám sát: KPI được ghi nhận ngay khi nghiệm thu', async () => {
      const { service, cycles } = makeService({ cycle: { kpiTargets } as Partial<ProjectCycleDocument>, tasks: done, kpiCounts });
      await service.accept(actor, projectId.toString(), cycleId.toString(), {});
      expect((cycles.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set.kpiResult).toEqual(
        expect.objectContaining({ status: CycleKpiStatus.Confirmed, confirmedBy: leaderId }),
      );
    });

    it('chỉ người giám sát chốt KPI', async () => {
      const accepted = {
        status: ProjectCycleStatus.Accepted,
        kpiResult: { status: CycleKpiStatus.AwaitingConfirm, items: [], achieved: true },
      } as unknown as Partial<ProjectCycleDocument>;
      const supervised = { ...project, supervisorIds: [supervisorId] } as unknown as ProjectDocument;
      const leader = makeService({ cycle: accepted, project: supervised });
      await expect(leader.service.confirmKpi(actor, projectId.toString(), cycleId.toString(), {})).rejects.toBeInstanceOf(ForbiddenException);

      const ok = makeService({ cycle: accepted, project: supervised, updatedCycle: { ...accepted, kpiResult: { items: [], status: CycleKpiStatus.Confirmed } } });
      const supervisor = { ...actor, userId: supervisorId.toString(), role: WorkspaceRole.Admin };
      await ok.service.confirmKpi(supervisor, projectId.toString(), cycleId.toString(), { note: 'Đồng ý' });
      expect((ok.cycles.findOneAndUpdate as jest.Mock).mock.calls[0][1].$set).toEqual(expect.objectContaining({
        'kpiResult.status': CycleKpiStatus.Confirmed,
        'kpiResult.confirmNote': 'Đồng ý',
      }));
    });
  });
});
