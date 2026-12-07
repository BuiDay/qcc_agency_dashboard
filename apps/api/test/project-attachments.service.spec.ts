import { WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { ProjectAttachmentsService } from '../src/projects/project-attachments.service';
import { ProjectDocument } from '../src/projects/schemas/project.schema';
import { ProjectsService } from '../src/projects/projects.service';
import { Activity } from '../src/tasks/schemas/activity.schema';
import { Attachment } from '../src/tasks/schemas/attachment.schema';

describe('ProjectAttachmentsService (link tài liệu dự án)', () => {
  const workspaceId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const leaderId = new Types.ObjectId();
  const staffId = new Types.ObjectId();
  const project = { _id: projectId, workspaceId, leaderIds: [leaderId], memberIds: [staffId] } as unknown as ProjectDocument;
  const actor = (userId: Types.ObjectId, role: WorkspaceRole) => ({ userId: userId.toString(), memberId: 'm', workspaceId: workspaceId.toString(), role });

  function build() {
    const attachments = {
      countDocuments: jest.fn().mockResolvedValue(0),
      create: jest.fn(async (doc: Record<string, unknown>) => ({ ...doc, _id: new Types.ObjectId() })),
      find: jest.fn().mockReturnValue({ sort: () => ({ lean: () => ({ exec: () => Promise.resolve([]) }) }) }),
    };
    const activities = { create: jest.fn().mockResolvedValue({}) };
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      get: jest.fn().mockResolvedValue(project),
      resource: jest.fn().mockReturnValue({ workspaceId: workspaceId.toString(), projectLeaderIds: [leaderId.toString()] }),
    } as unknown as ProjectsService;
    const service = new ProjectAttachmentsService(
      attachments as unknown as Model<Attachment>,
      activities as unknown as Model<Activity>,
      new PolicyService(),
      projectsService,
    );
    return { service, attachments, activities };
  }

  it('Leader thêm link: không gắn task, nhận diện nguồn, ghi hoạt động cấp dự án', async () => {
    const { service, attachments, activities } = build();
    await service.add(actor(leaderId, WorkspaceRole.Leader), projectId.toString(), { url: 'https://drive.google.com/drive/folders/abc' });
    const doc = (attachments.create as jest.Mock).mock.calls[0][0];
    expect(doc).toEqual(expect.objectContaining({ projectId, provider: 'google_drive', name: 'Google Drive' }));
    expect(doc.taskId).toBeUndefined();
    expect(activities.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'project.attachment_added', projectId }));
  });

  it('nhân viên không thêm được; danh sách chỉ lấy link cấp dự án', async () => {
    const { service, attachments } = build();
    await expect(service.add(actor(staffId, WorkspaceRole.Designer), projectId.toString(), { url: 'https://x.com' })).rejects.toThrow();
    await service.list(actor(staffId, WorkspaceRole.Designer), projectId.toString());
    expect(attachments.find).toHaveBeenCalledWith({ workspaceId, projectId, taskId: { $exists: false }, inline: { $ne: true } });
  });
});
