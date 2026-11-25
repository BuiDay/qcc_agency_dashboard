import { Action, WorkspaceRole } from '@qcc/shared';
import { Actor } from '../src/common/interfaces/actor.interface';
import { PolicyService } from '../src/common/policy/policy.service';

describe('PolicyService', () => {
  const policy = new PolicyService();
  const staff: Actor = {
    userId: 'user-1',
    memberId: 'member-1',
    workspaceId: 'workspace-1',
    role: WorkspaceRole.Designer,
  };

  it('chỉ Admin được đọc và quản lý danh sách thành viên workspace', () => {
    expect(
      policy.can(staff, Action.MembersRead, {
        workspaceId: staff.workspaceId,
      }),
    ).toBe(false);
    expect(
      policy.can(staff, Action.MembersCreate, {
        workspaceId: staff.workspaceId,
      }),
    ).toBe(false);
    expect(
      policy.can(
        { ...staff, role: WorkspaceRole.Admin },
        Action.MembersRead,
        { workspaceId: staff.workspaceId },
      ),
    ).toBe(true);
  });

  it('chỉ Admin được tạo user trong workspace', () => {
    expect(
      policy.can(staff, Action.UserCreate, {
        workspaceId: staff.workspaceId,
      }),
    ).toBe(false);
    expect(
      policy.can(
        { ...staff, role: WorkspaceRole.Admin },
        Action.UserCreate,
        { workspaceId: staff.workspaceId },
      ),
    ).toBe(true);
  });

  it('không cho truy cập chéo workspace, kể cả admin', () => {
    expect(
      policy.can(
        { ...staff, role: WorkspaceRole.Admin },
        Action.MembersRead,
        { workspaceId: 'another-workspace' },
      ),
    ).toBe(false);
  });

  it('chỉ cho staff xem hồ sơ của chính họ', () => {
    expect(
      policy.can(staff, Action.UserRead, { userId: staff.userId }),
    ).toBe(true);
    expect(
      policy.can(staff, Action.UserRead, { userId: 'user-2' }),
    ).toBe(false);
  });

  it('cho phép Leader tạo task và giới hạn workflow vào task được giao', () => {
    expect(
      policy.can(staff, Action.TasksCreate, {
        workspaceId: staff.workspaceId,
        projectLeaderIds: [staff.userId],
      }),
    ).toBe(true);
    expect(
      policy.can(staff, Action.TasksSubmit, {
        workspaceId: staff.workspaceId,
        ownerId: staff.userId,
      }),
    ).toBe(true);
    expect(
      policy.can(staff, Action.TasksSubmit, {
        workspaceId: staff.workspaceId,
        ownerId: 'user-2',
      }),
    ).toBe(false);
  });

  it('cho phép Leader tiếp nhận task được giao cho chính mình', () => {
    const leader = { ...staff, role: WorkspaceRole.Leader };
    expect(
      policy.can(leader, Action.TasksAccept, {
        workspaceId: leader.workspaceId,
        ownerId: leader.userId,
      }),
    ).toBe(true);
    expect(
      policy.can(leader, Action.TasksAccept, {
        workspaceId: leader.workspaceId,
        ownerId: 'another-user',
      }),
    ).toBe(false);
  });

  it('chỉ Leader của project được quản lý task và thêm thành viên', () => {
    const project = {
      workspaceId: staff.workspaceId,
      projectLeaderIds: ['leader-1'],
    };
    expect(policy.can(staff, Action.ProjectsRead, project)).toBe(true);
    expect(
      policy.can(
        { ...staff, userId: 'leader-1' },
        Action.TasksCreate,
        project,
      ),
    ).toBe(true);
    expect(
      policy.can(
        { ...staff, userId: 'leader-1' },
        Action.ProjectsManageMembers,
        project,
      ),
    ).toBe(true);
    expect(policy.can(staff, Action.TasksCreate, project)).toBe(false);
    expect(policy.can(staff, Action.ProjectsManageMembers, project)).toBe(
      false,
    );
  });

  it('chỉ Leader của project quản lý chu kỳ; chỉ Admin duyệt yêu cầu delay', () => {
    const project = {
      workspaceId: staff.workspaceId,
      projectLeaderIds: ['leader-1'],
    };
    const leader = { ...staff, userId: 'leader-1' };
    const admin = { ...staff, role: WorkspaceRole.Admin };

    expect(policy.can(leader, Action.ProjectCyclesManage, project)).toBe(true);
    expect(policy.can(staff, Action.ProjectCyclesManage, project)).toBe(false);
    expect(policy.can(leader, Action.ProjectCyclesRequestDelay, project)).toBe(true);
    expect(policy.can(admin, Action.ProjectCyclesRequestDelay, project)).toBe(false);
    expect(policy.can(admin, Action.ProjectCyclesSetAcceptanceDate, project)).toBe(false);
    expect(policy.can(leader, Action.ProjectCyclesReviewDelay, project)).toBe(false);
    expect(policy.can(admin, Action.ProjectCyclesReviewDelay, project)).toBe(true);
  });

  it('chỉ Admin được đọc báo cáo nghiệm thu chu kỳ', () => {
    const project = {
      workspaceId: staff.workspaceId,
      projectLeaderIds: ['leader-1'],
    };
    const admin = { ...staff, role: WorkspaceRole.Admin };

    expect(policy.can(staff, Action.ProjectCyclesReportRead, project)).toBe(false);
    expect(
      policy.can(
        { ...staff, role: WorkspaceRole.Leader, userId: 'leader-1' },
        Action.ProjectCyclesReportRead,
        project,
      ),
    ).toBe(false);
    expect(policy.can(admin, Action.ProjectCyclesReportRead, project)).toBe(true);
    expect(
      policy.can(admin, Action.ProjectCyclesReportRead, {
        ...project,
        workspaceId: 'another-workspace',
      }),
    ).toBe(false);
  });

  describe('đính kèm link', () => {
    const task = {
      workspaceId: staff.workspaceId,
      ownerId: 'owner-1',
      collaboratorIds: ['collab-1'],
      projectLeaderIds: ['leader-1'],
    };
    const as = (userId: string, role = WorkspaceRole.Designer): Actor => ({ ...staff, userId, role });

    it('Leader, người phụ trách, người phối hợp được thêm link; người ngoài thì không', () => {
      expect(policy.can(as('leader-1', WorkspaceRole.Leader), Action.TasksAttachmentsAdd, task)).toBe(true);
      expect(policy.can(as('owner-1'), Action.TasksAttachmentsAdd, task)).toBe(true);
      expect(policy.can(as('collab-1'), Action.TasksAttachmentsAdd, task)).toBe(true);
      expect(policy.can(as('stranger'), Action.TasksAttachmentsAdd, task)).toBe(false);
      expect(policy.can(as('admin-1', WorkspaceRole.Admin), Action.TasksAttachmentsAdd, task)).toBe(true);
    });

    it('chỉ người đã thêm, Leader hoặc Admin được gỡ link', () => {
      const link = { ...task, createdBy: 'collab-1' };
      expect(policy.can(as('collab-1'), Action.TasksAttachmentsRemove, link)).toBe(true);
      expect(policy.can(as('owner-1'), Action.TasksAttachmentsRemove, link)).toBe(false);
      expect(policy.can(as('leader-1', WorkspaceRole.Leader), Action.TasksAttachmentsRemove, link)).toBe(true);
      expect(policy.can(as('admin-1', WorkspaceRole.Admin), Action.TasksAttachmentsRemove, link)).toBe(true);
    });

    it('không thao tác chéo workspace', () => {
      expect(policy.can(as('owner-1'), Action.TasksAttachmentsAdd, { ...task, workspaceId: 'workspace-khac' })).toBe(false);
    });
  });
});
