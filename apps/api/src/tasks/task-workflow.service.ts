import { ConflictException, Injectable } from '@nestjs/common';
import {
  AcceptanceStatus,
  ErrorCode,
  SUBMITTABLE_STATUSES,
  TaskApprovalStatus,
  TaskReviewResult,
  TaskStatusType,
} from '@qcc/shared';
import {
  TaskAcceptance,
  TaskReview,
} from './schemas/task.schema';

export interface TaskWorkflowState {
  statusType: TaskStatusType;
  acceptance: TaskAcceptance;
  revisionCount: number;
  deliveredAt?: Date;
}

export interface TaskReviewEntry extends Omit<TaskReview, 'by'> {
  by: string;
}

export interface TaskWorkflowChanges {
  statusType?: TaskStatusType;
  acceptance?: TaskAcceptance;
  approvalStatus?: TaskApprovalStatus;
  submissionNote?: string;
  revisionCount?: number;
  statusChangedAt?: Date;
  completedAt?: Date;
  deliveredAt?: Date;
  reviewHistory?: TaskReviewEntry[];
  /** Lần nộp duyệt (service thêm vào khi nộp) */
  submissionHistory?: { by: string; note: string; at: Date }[];
}

@Injectable()
export class TaskWorkflowService {
  accept(task: TaskWorkflowState, now = new Date()): TaskWorkflowChanges {
    this.requireAcceptancePending(task);
    // Tiếp nhận ở cột "Tiếp nhận công việc" → tự sang "Đang thực hiện"
    return {
      acceptance: { status: AcceptanceStatus.Accepted, at: now },
      ...(task.statusType === TaskStatusType.Todo
        ? { statusType: TaskStatusType.InProgress, statusChangedAt: now }
        : {}),
    };
  }

  decline(
    task: TaskWorkflowState,
    reason: string,
    now = new Date(),
  ): TaskWorkflowChanges {
    this.requireAcceptancePending(task);
    return {
      acceptance: { status: AcceptanceStatus.Declined, at: now, reason },
    };
  }

  submit(
    task: TaskWorkflowState,
    note = '',
    now = new Date(),
  ): TaskWorkflowChanges {
    if (
      task.acceptance.status !== AcceptanceStatus.Accepted ||
      !SUBMITTABLE_STATUSES.includes(task.statusType)
    ) {
      this.invalidTransition();
    }
    return {
      statusType: TaskStatusType.InternalReview,
      approvalStatus: TaskApprovalStatus.Pending,
      submissionNote: note,
      statusChangedAt: now,
      // Lần nộp đầu tiên = bàn giao (tính đúng/trễ hạn)
      ...(task.deliveredAt ? {} : { deliveredAt: now }),
    };
  }

  review(
    task: TaskWorkflowState,
    actorId: string,
    result: TaskReviewResult,
    note = '',
    now = new Date(),
  ): TaskWorkflowChanges {
    if (task.statusType !== TaskStatusType.InternalReview) {
      this.invalidTransition();
    }
    const approved = result === TaskReviewResult.Approved;
    return {
      statusType: approved
        ? TaskStatusType.ClientReview
        : TaskStatusType.Revision,
      approvalStatus: approved
        ? TaskApprovalStatus.Approved
        : TaskApprovalStatus.RevisionRequired,
      revisionCount: task.revisionCount + (approved ? 0 : 1),
      statusChangedAt: now,
      reviewHistory: [
        {
          by: actorId,
          result,
          note,
          source: 'internal',
          at: now,
        },
      ],
    };
  }

  clientReview(
    task: TaskWorkflowState,
    actorId: string,
    result: TaskReviewResult,
    note = '',
    now = new Date(),
  ): TaskWorkflowChanges {
    if (task.statusType !== TaskStatusType.ClientReview) {
      this.invalidTransition();
    }
    const approved = result === TaskReviewResult.Approved;
    // Khách duyệt đạt → Hoàn thành; yêu cầu sửa → Chỉnh sửa (vòng feedback mới)
    return {
      statusType: approved ? TaskStatusType.Done : TaskStatusType.Revision,
      ...(approved ? { completedAt: now } : {}),
      approvalStatus: approved
        ? TaskApprovalStatus.Approved
        : TaskApprovalStatus.RevisionRequired,
      revisionCount: task.revisionCount + (approved ? 0 : 1),
      statusChangedAt: now,
      reviewHistory: [
        {
          by: actorId,
          result,
          note,
          source: 'client',
          at: now,
        },
      ],
    };
  }

  private requireAcceptancePending(task: TaskWorkflowState): void {
    if (task.acceptance.status !== AcceptanceStatus.Pending) {
      this.invalidTransition();
    }
  }

  private invalidTransition(): never {
    throw new ConflictException(ErrorCode.InvalidTaskTransition);
  }
}
