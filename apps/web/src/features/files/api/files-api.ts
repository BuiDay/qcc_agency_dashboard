import { ALLOWED_UPLOAD_MIME_TYPES, isImageMimeType, MAX_UPLOAD_BYTES } from '@qcc/shared';
import type { ApiAttachment } from '@/features/tasks/api/tasks-api';
import { apiPath } from '@/lib/api-path';

/** Tệp đã tải lên (đính kèm kind=file) */
export type UploadedFile = ApiAttachment & { mimeType?: string; size?: number; inline?: boolean };

/** Link xem tệp qua API (API kiểm tra quyền rồi chuyển sang link tạm của S3). download = tải về */
export const fileUrl = (attachmentId: string, download = false) => apiPath(`/files/${attachmentId}${download ? '?download=1' : ''}`);

async function post<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(apiPath(path), {
    method: 'POST',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new Error(error?.code ?? error?.message ?? 'UPLOAD_FAILED');
  }
  return response.json();
}

/** Kiểm tra trước khi gửi (backend vẫn kiểm tra lại) */
export function validateUpload(file: File, imageOnly = false) {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('FILE_TOO_LARGE');
  if (!ALLOWED_UPLOAD_MIME_TYPES.includes(file.type) || (imageOnly && !isImageMimeType(file.type))) throw new Error('FILE_TYPE_NOT_ALLOWED');
}

/**
 * Tải 1 tệp: xin link ký → PUT thẳng lên S3 → báo API xác nhận.
 * target.taskId: tệp của task (inline = ảnh trong mô tả/bình luận); target.projectId: ảnh trong mô tả khi đang tạo task.
 */
export async function uploadFile(file: File, target: { taskId?: string; projectId?: string; inline?: boolean }): Promise<UploadedFile> {
  validateUpload(file, target.inline || !target.taskId);
  const path = target.taskId ? `/tasks/${encodeURIComponent(target.taskId)}/uploads` : `/projects/${encodeURIComponent(target.projectId ?? '')}/uploads`;
  const { attachment, uploadUrl } = await post<{ attachment: UploadedFile; uploadUrl: string }>(path, {
    name: file.name,
    mimeType: file.type,
    size: file.size,
    inline: Boolean(target.inline),
  });
  const put = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
  if (!put.ok) throw new Error('UPLOAD_INCOMPLETE');
  return post<UploadedFile>(`/uploads/${attachment._id}/complete`);
}

/** Dung lượng dễ đọc: 1,2 MB */
export function formatBytes(size?: number) {
  if (!size) return '';
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB`;
}
