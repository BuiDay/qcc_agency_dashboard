import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ProjectRole, WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../src/common/interfaces/actor.interface';
import { PolicyService } from '../src/common/policy/policy.service';
import { Member } from '../src/members/schemas/member.schema';
import { NotificationsService } from '../src/notifications/notifications.service';
import { Project, ProjectDocument } from '../src/projects/schemas/project.schema';
import { ProjectsService } from '../src/projects/projects.service';

describe('ProjectsService team', () => {
  const workspaceId = new Types.ObjectId('507f1f77bcf86cd799439011');
  const leaderId = new Types.ObjectId('507f1f77bcf86cd799439012');
  const memberId = new Types.ObjectId('507f1f77bcf86cd799439013');
  const adminId = new Types.ObjectId('507f1f77bcf86cd799439017');
  const adminActor: Actor = {
    userId: adminId.toString(),
    memberId: '507f1f77bcf86cd799439018',
    workspaceId: workspaceId.toString(),
    role: WorkspaceRole.Admin,
  };
  const actor: Actor = {
    userId: leaderId.toString(),
    memberId: '507f1f77bcf86cd799439014',
    workspaceId: workspaceId.toString(),
    role: WorkspaceRole.Designer,
  };

  it('returns names and project roles for the assigned team', async () => {
    const project = {
      workspaceId,
      leaderIds: [leaderId],
      memberIds: [memberId],
      supervisorIds: [adminId],
    } as unknown as ProjectDocument;
    const rows = [
      {
        userId: { _id: adminId, name: 'Quỳnh' },
        role: WorkspaceRole.Admin,
        active: true,
      },
      {
        userId: { _id: memberId, name: 'An' },
        role: WorkspaceRole.Designer,
        active: true,
      },
      {
        userId: { _id: leaderId, name: 'Bình' },
        role: WorkspaceRole.Leader,
        active: true,
      },
    ];
    const query = {
      populate: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(rows),
    };
    const members = {
      find: jest.fn().mockReturnValue(query),
    } as unknown as Model<Member>;
    const service = new ProjectsService(
      {} as Model<Project>,
      members,
      new PolicyService(),
      {} as NotificationsService,
    );
    jest.spyOn(service, 'findActive').mockResolvedValue(project);

    await expect(service.team(actor, 'project-id')).resolves.toEqual([
      expect.objectContaining({
        userId: leaderId.toString(),
        name: 'Bình',
      }),
      expect.objectContaining({
        userId: memberId.toString(),
        name: 'An',
        projectRole: ProjectRole.Member,
      }),
      // Người giám sát cũng nằm trong đội ngũ dự án (chọn làm người duyệt / phụ trách)
      expect.objectContaining({
        userId: adminId.toString(),
        name: 'Quỳnh',
        projectRole: ProjectRole.Supervisor,
      }),
    ]);
    expect((members.find as jest.Mock).mock.calls[0][0].userId.$in).toEqual([leaderId, memberId, adminId]);
    expect(query.populate).toHaveBeenCalledWith(
      'userId',
      'name avatar',
    );
  });

  it('requires project read permission before returning team information', async () => {
    const service = new ProjectsService(
      {} as Model<Project>,
      {} as Model<Member>,
      new PolicyService(),
      {} as NotificationsService,
    );
    jest.spyOn(service, 'findActive').mockResolvedValue({
      workspaceId,
      leaderIds: [new Types.ObjectId('507f1f77bcf86cd799439015')],
      memberIds: [],
    } as unknown as ProjectDocument);

    await expect(
      service.team(
        { ...actor, workspaceId: '507f1f77bcf86cd799439016' },
        'project-id',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates a project with active workspace Admins as supervisors', async () => {
    const projectId = new Types.ObjectId();
    const createdProject = {
      _id: projectId,
      workspaceId,
      name: 'Social',
      leaderIds: [leaderId],
      memberIds: [],
      supervisorIds: [adminId],
    };
    const projects = {
      create: jest.fn().mockResolvedValue(createdProject),
    } as unknown as Model<Project>;
    const members = {
      countDocuments: jest.fn()
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(1),
    } as unknown as Model<Member>;
    const notifications = {
      createForUsers: jest.fn().mockResolvedValue([]),
    } as unknown as NotificationsService;
    const service = new ProjectsService(
      projects,
      members,
      new PolicyService(),
      notifications,
    );

    await service.create(adminActor, {
      name: 'Social',
      leaderIds: [leaderId.toString()],
      supervisorIds: [adminId.toString()],
    });

    expect(members.countDocuments).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ role: WorkspaceRole.Admin }),
    );
    expect(projects.create).toHaveBeenCalledWith(
      expect.objectContaining({ supervisorIds: [adminId] }),
    );
    expect(notifications.createForUsers).toHaveBeenCalledWith(
      adminActor,
      expect.arrayContaining([leaderId, adminId]),
      expect.objectContaining({ projectId }),
      'project.member_added',
      expect.any(String),
      expect.any(String),
    );
  });

  it('rejects supervisors who are not active Admins in the workspace', async () => {
    const projects = {
      create: jest.fn(),
    } as unknown as Model<Project>;
    const members = {
      countDocuments: jest.fn()
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(0),
    } as unknown as Model<Member>;
    const service = new ProjectsService(
      projects,
      members,
      new PolicyService(),
      {} as NotificationsService,
    );

    await expect(
      service.create(adminActor, {
        name: 'Social',
        leaderIds: [leaderId.toString()],
        supervisorIds: [memberId.toString()],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(projects.create).not.toHaveBeenCalled();
  });
});
