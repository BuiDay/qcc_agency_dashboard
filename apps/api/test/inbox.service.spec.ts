import {
  AcceptanceStatus,
  CycleDelayStatus,
  CycleKpiStatus,
  DueDateChangeStatus,
  InboxItemKind,
  ProjectCycleStatus,
  TaskStatusType,
  WorkspaceRole,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { InboxService } from '../src/dashboard/inbox.service';
import { ProjectCycle } from '../src/projects/schemas/project-cycle.schema';
import { Project } from '../src/projects/schemas/project.schema';
import { Task } from '../src/tasks/schemas/task.schema';
import { User } from '../src/users/schemas/user.schema';

const query = (value: unknown) => {
  const chain = { select: () => chain, lean: () => chain, exec: () => Promise.resolve(value) };
  return chain;
};

describe('InboxService.list (Cần bạn xử lý)', () => {
  const workspaceId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const cycleId = new Types.ObjectId();
  const leaderId = new Types.ObjectId();
  const supervisorId = new Types.ObjectId();
  const reviewerId = new Types.ObjectId();
  const staffId = new Types.ObjectId();
  const at = (h: number) => new Date(Date.UTC(2026, 10, 25, h));
  const base = { projectId, cycleId, ownerId: staffId, dueDateHistory: [] as unknown[], acceptance: { status: AcceptanceStatus.Accepted } };
  const tasks = [
    // Chờ duyệt, không chọn người duyệt → Leader
    { ...base, _id: new Types.ObjectId(), title: 'Banner', statusType: TaskStatusType.InternalReview, statusChangedAt: at(1) },
    // Chờ duyệt, có người duyệt riêng → chỉ người duyệt
    { ...base, _id: new Types.ObjectId(), title: 'Video', statusType: TaskStatusType.InternalReview, reviewerId, statusChangedAt: at(2) },
    // Xin dời đã được Leader duyệt → chờ giám sát
    { ...base, _id: new Types.ObjectId(), title: 'Ảnh Noel', statusType: TaskStatusType.InProgress,
      dueDateHistory: [{ status: DueDateChangeStatus.LeaderApproved, requestedBy: staffId, requestedAt: at(3), leaderReviewedAt: at(4), newDueDate: at(30), reason: 'Studio hỏng đèn' }] },
    // Báo bận
    { ...base, _id: new Types.ObjectId(), title: 'Standee', statusType: TaskStatusType.Todo, acceptance: { status: AcceptanceStatus.Declined, reason: 'Bận', at: at(5) } },
  ];
  const project = { _id: projectId, name: 'Cà phê Mộc', leaderIds: [leaderId], supervisorIds: [supervisorId] };
  const activeCycle = { _id: cycleId, projectId, name: 'Tháng 11', delayRequests: [{ status: CycleDelayStatus.Pending, requestedBy: leaderId, requestedAt: at(6), reason: 'Khách chậm' }] };
  const kpiCycle = { _id: new Types.ObjectId(), projectId, name: 'Tháng 10', kpiResult: { status: CycleKpiStatus.AwaitingConfirm, items: [] }, acceptedAt: at(0) };

  function service() {
    const cycleFind = jest.fn((filter: { status: ProjectCycleStatus }) => query(filter.status === ProjectCycleStatus.Active ? [activeCycle] : [kpiCycle]));
    return new InboxService(
      { find: jest.fn().mockReturnValue(query(tasks)) } as unknown as Model<Task>,
      { find: jest.fn().mockReturnValue(query([project])) } as unknown as Model<Project>,
      { find: cycleFind } as unknown as Model<ProjectCycle>,
      { find: jest.fn().mockReturnValue(query([{ _id: staffId, name: 'Hà' }, { _id: leaderId, name: 'Minh Anh' }])) } as unknown as Model<User>,
      new PolicyService(),
    );
  }
  const actor = (userId: Types.ObjectId, role: WorkspaceRole) => ({ userId: userId.toString(), memberId: 'm', workspaceId: workspaceId.toString(), role });

  it('người giám sát: xác nhận dời hạn quá hạn, báo bận, chốt KPI, xin gia hạn đợt', async () => {
    const items = await service().list(actor(supervisorId, WorkspaceRole.Admin));
    expect(items.map((item) => item.kind)).toEqual([
      InboxItemKind.KpiConfirm,
      InboxItemKind.RescheduleSupervisor,
      InboxItemKind.Declined,
      InboxItemKind.CycleDelay,
    ]);
    expect(items[1]).toEqual(expect.objectContaining({ title: 'Ảnh Noel', fromName: 'Hà', note: 'Studio hỏng đèn' }));
  });

  it('Leader: bài chờ duyệt không có người duyệt riêng, báo bận; không thấy bước chờ giám sát', async () => {
    const items = await service().list(actor(leaderId, WorkspaceRole.Leader));
    expect(items.map((item) => `${item.kind}:${item.title}`)).toEqual([`${InboxItemKind.Review}:Banner`, `${InboxItemKind.Declined}:Standee`]);
  });

  it('người duyệt riêng: chỉ thấy bài mình được giao duyệt', async () => {
    const items = await service().list(actor(reviewerId, WorkspaceRole.Designer));
    expect(items.map((item) => item.title)).toEqual(['Video']);
  });
});
