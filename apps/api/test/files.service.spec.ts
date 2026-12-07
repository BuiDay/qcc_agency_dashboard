import { AttachmentKind, ErrorCode, WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { ProjectCyclesService } from '../src/projects/project-cycles.service';
import { ProjectsService } from '../src/projects/projects.service';
import { StorageService } from '../src/storage/storage.service';
import { FilesService } from '../src/tasks/files.service';
import { Activity } from '../src/tasks/schemas/activity.schema';
import { Attachment } from '../src/tasks/schemas/attachment.schema';
import { Task } from '../src/tasks/schemas/task.schema';

describe('FilesService (tệp S3)', () => {
  const workspaceId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const taskId = new Types.ObjectId();
  const leaderId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const staffId = new Types.ObjectId();
  const actorOf = (userId: Types.ObjectId, role = WorkspaceRole.Designer) =>
    ({ userId: String(userId), workspaceId: String(workspaceId), role, memberId: String(new Types.ObjectId()) }) as never;
  const project = { _id: projectId, workspaceId, leaderIds: [leaderId], supervisorIds: [], memberIds: [ownerId, staffId] };
  const task = { _id: taskId, workspaceId, projectId, ownerId, collaboratorIds: [], cycleId: new Types.ObjectId() };

  function build(stored: Record<string, unknown> | null = null, head: unknown = { size: 1000 }) {
    const created: Record<string, unknown>[] = [];
    const doc = stored && {
      ...stored,
      save: jest.fn(),
      deleteOne: jest.fn(),
      toObject() {
        return { ...stored, uploadedAt: (this as { uploadedAt?: Date }).uploadedAt };
      },
    };
    const attachments = {
      countDocuments: jest.fn().mockResolvedValue(0),
      create: jest.fn(async (data: Record<string, unknown>) => {
        created.push(data);
        return { ...data, toObject: () => ({ ...data }) };
      }),
      findOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve(doc) }),
    };
    const tasks = {
      findOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve(task) }),
      findById: jest.fn().mockReturnValue({ exec: () => Promise.resolve(task) }),
      updateOne: jest.fn().mockReturnValue({ exec: () => Promise.resolve({}) }),
    };
    const activities = { create: jest.fn() };
    const storage = {
      enabled: true,
      buildKey: jest.fn().mockReturnValue('ws/k/file.png'),
      presignUpload: jest.fn().mockResolvedValue('https://s3/put'),
      presignDownload: jest.fn().mockResolvedValue('https://s3/get'),
      head: jest.fn().mockResolvedValue(head),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    const projectsService = {
      findActive: jest.fn().mockResolvedValue(project),
      get: jest.fn().mockResolvedValue(project),
      resource: (p: typeof project) => ({ workspaceId: String(p.workspaceId), projectLeaderIds: p.leaderIds.map(String) }),
    } as unknown as ProjectsService;
    const service = new FilesService(
      attachments as unknown as Model<Attachment>,
      tasks as unknown as Model<Task>,
      activities as unknown as Model<Activity>,
      new PolicyService(),
      projectsService,
      { assertTaskCycleActive: jest.fn() } as unknown as ProjectCyclesService,
      storage as unknown as StorageService,
    );
    return { service, attachments, tasks, activities, storage, created, doc };
  }

  it('người phụ trách xin link tải ảnh → tạo bản ghi chờ + link ký; không lộ storageKey', async () => {
    const { service, created } = build();
    const result = await service.createTaskUpload(actorOf(ownerId), String(taskId), { name: 'Banner.png', mimeType: 'image/png', size: 1000 });
    expect(result.uploadUrl).toBe('https://s3/put');
    expect(created[0]).toMatchObject({ kind: AttachmentKind.File, taskId, inline: false, storageKey: 'ws/k/file.png' });
    expect(created[0].uploadedAt).toBeUndefined();
    expect(result.attachment).not.toHaveProperty('storageKey');
  });

  it('chặn tệp quá 20 MB, loại không cho phép, ảnh inline phải là ảnh', async () => {
    const { service } = build();
    const actor = actorOf(ownerId);
    await expect(service.createTaskUpload(actor, String(taskId), { name: 'a.mp4', mimeType: 'video/mp4', size: 100 })).rejects.toThrow(ErrorCode.FileTypeNotAllowed);
    await expect(service.createTaskUpload(actor, String(taskId), { name: 'a.png', mimeType: 'image/png', size: 21 * 1024 * 1024 })).rejects.toThrow(ErrorCode.FileTooLarge);
    await expect(service.createTaskUpload(actor, String(taskId), { name: 'a.pdf', mimeType: 'application/pdf', size: 10, inline: true })).rejects.toThrow(ErrorCode.FileTypeNotAllowed);
  });

  it('nhân viên khác: chỉ được chèn ảnh trong bình luận (inline), không thêm đính kèm task người khác', async () => {
    const { service } = build();
    const actor = actorOf(staffId);
    await expect(service.createTaskUpload(actor, String(taskId), { name: 'a.png', mimeType: 'image/png', size: 10 })).rejects.toThrow();
    await expect(service.createTaskUpload(actor, String(taskId), { name: 'a.png', mimeType: 'image/png', size: 10, inline: true })).resolves.toHaveProperty('uploadUrl');
  });

  it('xác nhận: chưa có trên S3 → UPLOAD_INCOMPLETE; có → uploadedAt + tăng số đính kèm + activity', async () => {
    const stored = { _id: new Types.ObjectId(), workspaceId, projectId, taskId, kind: AttachmentKind.File, name: 'Banner.png', storageKey: 'k', createdBy: ownerId, inline: false };
    const missing = build(stored, null);
    await expect(missing.service.completeUpload(actorOf(ownerId), String(stored._id))).rejects.toThrow(ErrorCode.UploadIncomplete);

    const ok = build(stored);
    await ok.service.completeUpload(actorOf(ownerId), String(stored._id));
    expect(ok.doc?.save).toHaveBeenCalled();
    expect(ok.tasks.updateOne).toHaveBeenCalledWith({ _id: taskId }, { $inc: { attachmentCount: 1 } });
    expect(ok.activities.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'task.attachment_added' }));
    // Người khác không xác nhận hộ
    await expect(build(stored).service.completeUpload(actorOf(staffId), String(stored._id))).rejects.toThrow();
  });

  it('xem tệp: ảnh mở trên trình duyệt, ?download=1 tải về', async () => {
    const stored = { _id: new Types.ObjectId(), workspaceId, projectId, taskId, kind: AttachmentKind.File, name: 'Ảnh.png', mimeType: 'image/png', storageKey: 'k', createdBy: ownerId, uploadedAt: new Date() };
    const { service, storage } = build(stored);
    expect(await service.downloadUrl(actorOf(staffId), String(stored._id))).toBe('https://s3/get');
    expect(storage.presignDownload).toHaveBeenLastCalledWith('k', 'Ảnh.png', true);
    await service.downloadUrl(actorOf(staffId), String(stored._id), true);
    expect(storage.presignDownload).toHaveBeenLastCalledWith('k', 'Ảnh.png', false);
  });
});
