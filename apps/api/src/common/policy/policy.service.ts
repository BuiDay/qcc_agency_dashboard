import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  Action,
  ErrorCode,
  isWorkspaceStaffRole,
  STAFF_LOCKED_STATUSES,
  TaskStatusType,
  WorkspaceRole,
} from '@qcc/shared';
import { Actor } from '../interfaces/actor.interface';

export interface PolicyResource {
  workspaceId?: string;
  userId?: string;
  ownerId?: string;
  statusType?: TaskStatusType;
  projectLeaderIds?: string[];
  collaboratorIds?: string[];
  /** Người tạo (VD người đã thêm link, người viết bình luận) */
  createdBy?: string;
  /** Người duyệt nội bộ của task */
  reviewerId?: string;
}

@Injectable()
export class PolicyService {
  can(actor: Actor, action: Action, resource: PolicyResource): boolean {
    if (
      resource.workspaceId &&
      resource.workspaceId !== actor.workspaceId
    ) {
      return false;
    }

    if (
      action === Action.UserRead &&
      resource.userId === actor.userId
    ) {
      return true;
    }

    if (
      action === Action.ProjectCyclesRequestDelay ||
      action === Action.ProjectCyclesSetAcceptanceDate
    ) {
      return (
        isWorkspaceStaffRole(actor.role) &&
        (resource.projectLeaderIds?.includes(actor.userId) ?? false)
      );
    }

    if (actor.role === WorkspaceRole.Admin) return true;

    if (isWorkspaceStaffRole(actor.role)) {
      switch (action) {
        case Action.ProjectsRead:
        case Action.ProjectCyclesRead:
        case Action.TasksRead:
        case Action.NotificationsRead:
        case Action.NotificationsUpdate:
          return true;
        case Action.ProjectCyclesReportRead:
          return false;
        case Action.ProjectsManageMembers:
        case Action.ProjectsAttachmentsManage:
        case Action.ProjectCyclesManage:
        case Action.TasksCreate:
        case Action.TasksUpdate:
        case Action.TasksArchive:
        case Action.TasksClientReview:
          return resource.projectLeaderIds?.includes(actor.userId) ?? false;
        case Action.TasksAccept:
        case Action.TasksDecline:
        case Action.TasksSubmit:
          return resource.ownerId === actor.userId;
        // Dời deadline: người thực hiện hoặc Leader dự án
        // Xác nhận đã air: người thực hiện hoặc Leader dự án
        case Action.TasksMarkAired:
          return (
            resource.ownerId === actor.userId ||
            (resource.projectLeaderIds?.includes(actor.userId) ?? false)
          );
        case Action.TasksRescheduleReview:
          return resource.projectLeaderIds?.includes(actor.userId) ?? false;
        case Action.TasksReschedule:
          return (
            resource.ownerId === actor.userId ||
            (resource.projectLeaderIds?.includes(actor.userId) ?? false)
          );
        // Duyệt nội bộ: Leader dự án hoặc người duyệt được chọn cho task
        case Action.TasksReview:
          return (
            (resource.projectLeaderIds?.includes(actor.userId) ?? false) ||
            (resource.reviewerId !== undefined && resource.reviewerId === actor.userId)
          );
        // Bình luận: ai đọc được task (nhân sự nội bộ) đều bình luận được
        case Action.TasksCommentCreate:
          return true;
        // Xoá bình luận: chỉ người viết (Admin đã được phép ở trên)
        case Action.TasksCommentDelete:
          return resource.createdBy === actor.userId;
        // Thêm link: Leader, người phụ trách, người phối hợp
        case Action.TasksAttachmentsAdd:
          return (
            (resource.projectLeaderIds?.includes(actor.userId) ?? false) ||
            resource.ownerId === actor.userId ||
            (resource.collaboratorIds?.includes(actor.userId) ?? false)
          );
        // Gỡ link: Leader hoặc chính người đã thêm
        case Action.TasksAttachmentsRemove:
          return (
            (resource.projectLeaderIds?.includes(actor.userId) ?? false) ||
            resource.createdBy === actor.userId
          );
        case Action.TasksMove:
          return (
            (resource.projectLeaderIds?.includes(actor.userId) ?? false) ||
            (resource.ownerId === actor.userId &&
              !(resource.statusType &&
                STAFF_LOCKED_STATUSES.includes(resource.statusType)))
          );
        default:
          break;
      }
    }

    return (
      actor.role !== WorkspaceRole.Client &&
      action === Action.WorkspaceRead
    );
  }

  assertCan(actor: Actor, action: Action, resource: PolicyResource): void {
    if (!this.can(actor, action, resource)) {
      throw new ForbiddenException(ErrorCode.Forbidden);
    }
  }
}
