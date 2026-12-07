import {
  AttachmentKind,
  AttachmentProvider,
  AcceptanceStatus,
  ContentType,
  DueDateChangeSource,
  DueDateChangeStatus,
  OPEN_DUE_DATE_STATUSES,
  TaskApprovalStatus,
  TaskReviewResult,
  TaskStatusType,
  TaskType,
} from '@qcc/shared';
import { apiPath } from '@/lib/api-path';

export interface ApiTask {
  _id: string;
  title: string;
  description: string;
  projectId: string;
  cycleId?: string;
  /** Task trước trong chuỗi (VD: Brief → Design) */
  previousTaskId?: string;
  taskType?: TaskType;
  airAt?: string;
  /** Loại nội dung của lịch lên bài (post/video) – đếm KPI đợt */
  contentType?: ContentType;
  /** Đã xác nhận air */
  airedAt?: string;
  airedBy?: string;
  airedUrl?: string;
  ownerId: string;
  collaboratorIds: string[];
  statusType: TaskStatusType;
  position: string;
  dueDate?: string;
  completedAt?: string;
  acceptance: {
    status: AcceptanceStatus;
    at?: string;
    reason?: string;
  };
  checklist?: { text: string; done: boolean }[];
  approvalStatus: TaskApprovalStatus;
  submissionNote: string;
  statusChangedAt: string;
  revisionCount: number;
  /** Số link đính kèm */
  attachmentCount?: number;
  /** Người duyệt nội bộ; trống = Leader dự án duyệt */
  reviewerId?: string;
  /** Số bình luận */
  commentCount?: number;
  /** Người giao việc (task cũ có thể thiếu) */
  createdBy?: string;
  /** Kết quả duyệt từng lần (nội bộ / khách) kèm góp ý */
  reviewHistory?: ApiTaskReview[];
  /** Mỗi lần nộp duyệt = 1 vòng, kèm ghi chú */
  submissionHistory?: { by: string; note: string; at: string }[];
  /** Lần đầu nộp duyệt (bàn giao) – tính đúng/trễ hạn */
  deliveredAt?: string;
  /** Lịch sử đổi deadline (gồm cả yêu cầu chờ duyệt / bị từ chối) */
  dueDateHistory?: ApiDueDateChange[];
}

export interface ApiTaskReview {
  by: string;
  result: TaskReviewResult;
  note: string;
  source: 'internal' | 'client';
  at: string;
}

export interface ApiDueDateChange {
  _id: string;
  previousDueDate?: string;
  newDueDate: string;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  source: DueDateChangeSource;
  status: DueDateChangeStatus;
  /** Bước Leader duyệt khi task quá hạn cần thêm người giám sát xác nhận */
  leaderReviewedBy?: string;
  leaderReviewedAt?: string;
  leaderReviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

/** Yêu cầu dời deadline đang xử lý – chờ Leader hoặc chờ người giám sát (mỗi task tối đa 1) */
export const pendingDueDateRequest = (task: Pick<ApiTask, 'dueDateHistory'>) =>
  task.dueDateHistory?.find((item) => OPEN_DUE_DATE_STATUSES.includes(item.status));

interface ApiErrorBody {
  code?: string;
  message?: string;
  details?: string[];
}

interface TaskFields {
  /** null = bỏ người duyệt (Leader duyệt) */
  reviewerId?: string | null;
  title?: string;
  description?: string;
  ownerId?: string;
  collaboratorIds?: string[];
  dueDate?: string | null;
  taskType?: TaskType;
  airAt?: string | null;
  contentType?: ContentType | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiPath(path), {
    credentials: 'include',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as ApiErrorBody | null;
    throw new Error(
      body?.details?.[0] ??
      body?.code ??
      body?.message ??
      'Không thể thực hiện thao tác task.',
    );
  }
  return response.json();
}

export function listProjectTasks(
  projectId: string,
  cycleId?: string,
): Promise<ApiTask[]> {
  return request<ApiTask[]>(
    `/tasks?projectId=${encodeURIComponent(projectId)}${cycleId ? `&cycleId=${encodeURIComponent(cycleId)}` : ''}`,
  );
}

export function listMyTasks(userId: string) {
  return request<ApiTask[]>(`/tasks?ownerId=${encodeURIComponent(userId)}`);
}

export function createTask(input: {
  title: string;
  projectId: string;
  ownerId: string;
  description?: string;
  collaboratorIds?: string[];
  dueDate?: string;
  taskType?: TaskType;
  airAt?: string;
  contentType?: ContentType;
  previousTaskId?: string;
  reviewerId?: string;
}) {
  return request<ApiTask>('/tasks', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function getTask(taskId: string) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}`);
}

export interface ApiAttachment {
  _id: string;
  kind: AttachmentKind;
  provider: AttachmentProvider;
  url: string;
  name: string;
  createdBy: string;
  createdAt: string;
  /** Tệp tải lên (kind=file) */
  mimeType?: string;
  size?: number;
}

export function listAttachments(taskId: string) {
  return request<ApiAttachment[]>(`/tasks/${encodeURIComponent(taskId)}/attachments`);
}

export function addAttachment(taskId: string, input: { url: string; name?: string }) {
  return request<ApiAttachment>(`/tasks/${encodeURIComponent(taskId)}/attachments`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function removeAttachment(taskId: string, attachmentId: string) {
  return request<{ success: boolean }>(
    `/tasks/${encodeURIComponent(taskId)}/attachments/${encodeURIComponent(attachmentId)}`,
    { method: 'DELETE' },
  );
}

/** Task tôi được chọn làm người duyệt */
export function listTasksToReview(userId: string) {
  return request<ApiTask[]>(`/tasks?reviewerId=${encodeURIComponent(userId)}`);
}

export interface ApiComment {
  _id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  body: string;
  deleted: boolean;
  createdAt: string;
}

export function listComments(taskId: string) {
  return request<ApiComment[]>(`/tasks/${encodeURIComponent(taskId)}/comments`);
}

export function addComment(taskId: string, body: string) {
  return request<ApiComment>(`/tasks/${encodeURIComponent(taskId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

export function removeComment(taskId: string, commentId: string) {
  return request<{ success: boolean }>(
    `/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`,
    { method: 'DELETE' },
  );
}

export function updateTask(taskId: string, input: TaskFields) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function archiveTask(taskId: string) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/archive`, {
    method: 'POST',
  });
}

export function moveTask(
  taskId: string,
  statusType: TaskStatusType,
  position: { afterTaskId?: string; beforeTaskId?: string } = {},
) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/move`, {
    method: 'POST',
    body: JSON.stringify({ statusType, ...position }),
  });
}

export function acceptTask(taskId: string) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/accept`, {
    method: 'POST',
  });
}

/** Xác nhận đã air (aired=false để huỷ) – chỉ bài đã air mới tính KPI đợt */
export function markTaskAired(taskId: string, aired: boolean, url = '') {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/aired`, {
    method: 'POST',
    body: JSON.stringify({ aired, url }),
  });
}

/** Leader/Admin duyệt / từ chối yêu cầu dời deadline */
export function reviewRescheduleRequest(taskId: string, requestId: string, approved: boolean, note = '') {
  return request<ApiTask>(
    `/tasks/${encodeURIComponent(taskId)}/reschedule-requests/${encodeURIComponent(requestId)}/review`,
    { method: 'POST', body: JSON.stringify({ approved, note }) },
  );
}

/** Dời deadline (Leader/Admin: đổi ngay) hoặc xin dời (người thực hiện: chờ duyệt); accept=true khi nhận việc kèm xin dời */
export function rescheduleTask(taskId: string, body: { dueDate: string; reason?: string; accept?: boolean }) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/reschedule`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function declineTask(taskId: string, reason: string) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/decline`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function submitTask(taskId: string, note = '') {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/submit`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}

export function reviewTask(
  taskId: string,
  result: TaskReviewResult,
  note = '',
) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/review`, {
    method: 'POST',
    body: JSON.stringify({ result, note }),
  });
}

export function reviewClientTask(
  taskId: string,
  result: TaskReviewResult,
  note = '',
) {
  return request<ApiTask>(`/tasks/${encodeURIComponent(taskId)}/client-review`, {
    method: 'POST',
    body: JSON.stringify({ result, note }),
  });
}
