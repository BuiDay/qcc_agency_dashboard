import {
  AcceptanceStatus,
  ContentType,
  DueDateChangeSource,
  DueDateChangeStatus,
  TaskApprovalStatus,
  TaskReviewResult,
  TaskStatusType,
  TaskType,
} from '@qcc/shared';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type TaskDocument = HydratedDocument<Task>;

@Schema({ _id: false })
export class TaskAcceptance {
  @Prop({
    type: String,
    enum: Object.values(AcceptanceStatus),
    default: AcceptanceStatus.Pending,
  })
  status!: AcceptanceStatus;

  @Prop()
  at?: Date;

  @Prop()
  reason?: string;
}

@Schema({ _id: false })
export class TaskReview {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  by!: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(TaskReviewResult), required: true })
  result!: TaskReviewResult;

  @Prop({ default: '' })
  note!: string;

  @Prop({ type: String, enum: ['internal', 'client'], required: true })
  source!: 'internal' | 'client';

  @Prop({ type: Date, required: true })
  at!: Date;
}

/** 1 lần nộp duyệt = bắt đầu 1 vòng duyệt (ghi chú nộp của từng vòng được giữ lại) */
@Schema({ _id: false })
export class TaskSubmission {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  by!: Types.ObjectId;

  @Prop({ type: String, default: '', maxlength: 2000 })
  note!: string;

  @Prop({ type: Date, required: true })
  at!: Date;
}

/**
 * 1 lần đổi deadline: hạn cũ → hạn mới, lý do, ai xin/đổi, lúc nào, trạng thái duyệt.
 * Người thực hiện xin → pending (deadline chưa đổi); Leader/Admin duyệt → approved (đổi deadline, không tính trễ).
 */
@Schema({ _id: true })
export class DueDateChange {
  @Prop({ type: Date })
  previousDueDate?: Date;

  @Prop({ type: Date, required: true })
  newDueDate!: Date;

  @Prop({ type: String, default: '', maxlength: 1000 })
  reason!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  requestedBy!: Types.ObjectId;

  @Prop({ type: Date, required: true })
  requestedAt!: Date;

  @Prop({ type: String, enum: Object.values(DueDateChangeStatus), required: true })
  status!: DueDateChangeStatus;

  /** Bước Leader duyệt (khi task quá hạn cần thêm người giám sát xác nhận) */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  leaderReviewedBy?: Types.ObjectId;

  @Prop({ type: Date })
  leaderReviewedAt?: Date;

  @Prop({ type: String, default: '', maxlength: 1000 })
  leaderReviewNote!: string;

  /** Người ra kết quả cuối (duyệt/từ chối) */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  reviewedBy?: Types.ObjectId;

  @Prop({ type: Date })
  reviewedAt?: Date;

  @Prop({ type: String, default: '', maxlength: 1000 })
  reviewNote!: string;

  @Prop({ type: String, enum: Object.values(DueDateChangeSource), required: true })
  source!: DueDateChangeSource;
}
export const DueDateChangeSchema = SchemaFactory.createForClass(DueDateChange);

@Schema({ timestamps: true, versionKey: false })
export class Task {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace', index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Client', index: true })
  clientId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Project', index: true })
  projectId!: Types.ObjectId;

  @Prop({
    type: SchemaTypes.ObjectId,
    required: true,
    ref: 'ProjectCycle',
    index: true,
  })
  cycleId!: Types.ObjectId;

  @Prop({
    type: String,
    enum: Object.values(TaskType),
    default: TaskType.Normal,
    index: true,
  })
  taskType!: TaskType;

  @Prop({ type: Date })
  airAt?: Date;

  /** Loại nội dung (bắt buộc với lịch lên bài): post | video – đếm KPI đợt */
  @Prop({ type: String, enum: Object.values(ContentType) })
  contentType?: ContentType;

  /** Xác nhận đã air (chỉ bài đã air mới tính KPI) */
  @Prop({ type: Date })
  airedAt?: Date;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  airedBy?: Types.ObjectId;

  /** Link bài đã đăng (tuỳ chọn) */
  @Prop({ type: String, default: '', maxlength: 2000 })
  airedUrl!: string;

  // Task trước trong chuỗi công việc (VD: Brief → Design). Cùng dự án, có thể khác đợt.
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Task', index: true })
  previousTaskId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'List' })
  listId?: Types.ObjectId;

  @Prop({ type: String, required: true })
  position!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 200 })
  title!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({
    type: String,
    enum: Object.values(TaskStatusType),
    default: TaskStatusType.Todo,
    index: true,
  })
  statusType!: TaskStatusType;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User', index: true })
  ownerId!: Types.ObjectId;

  @Prop({ type: [SchemaTypes.ObjectId], ref: 'User', default: [] })
  collaboratorIds!: Types.ObjectId[];

  @Prop({ type: Date, index: true })
  dueDate?: Date;

  @Prop({ type: Date })
  completedAt?: Date;

  @Prop({
    type: TaskAcceptance,
    default: () => ({ status: AcceptanceStatus.Pending }),
  })
  acceptance!: TaskAcceptance;

  @Prop({
    type: String,
    enum: Object.values(TaskApprovalStatus),
    default: TaskApprovalStatus.Pending,
  })
  approvalStatus!: TaskApprovalStatus;

  @Prop({ type: String, default: '' })
  submissionNote!: string;

  @Prop({ type: [TaskReview], default: [] })
  reviewHistory!: TaskReview[];

  /** Lịch sử nộp duyệt (mỗi lần nộp = 1 vòng) */
  @Prop({ type: [SchemaFactory.createForClass(TaskSubmission)], default: [] })
  submissionHistory!: TaskSubmission[];

  @Prop({ type: Number, default: 0 })
  revisionCount!: number;

  @Prop({ type: Date, default: Date.now })
  statusChangedAt!: Date;

  @Prop({ type: Boolean, default: false })
  archived!: boolean;

  /** Số link đính kèm (để thẻ hiện biểu tượng 📎 mà không cần tải danh sách) */
  @Prop({ type: Number, default: 0 })
  attachmentCount!: number;

  /** Người duyệt nội bộ; trống = Leader dự án duyệt */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', index: true })
  reviewerId?: Types.ObjectId;

  /** Số bình luận (hiện trên thẻ) */
  @Prop({ type: Number, default: 0 })
  commentCount!: number;

  /** Người giao việc (tạo task); task cũ có thể thiếu */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  createdBy?: Types.ObjectId;

  /** Thời điểm giao cho người phụ trách hiện tại (tạo task / đổi người) – nhắc tiếp nhận sau 4h, báo Leader sau 24h */
  @Prop({ type: Date })
  assignedAt?: Date;

  /** Lần đầu nộp duyệt (bàn giao) – dùng tính đúng/trễ hạn cho KPI */
  @Prop({ type: Date })
  deliveredAt?: Date;

  /** Lịch sử đổi deadline (kể cả yêu cầu chờ duyệt / bị từ chối) */
  @Prop({ type: [DueDateChangeSchema], default: [] })
  dueDateHistory!: DueDateChange[];
}

export const TaskSchema = SchemaFactory.createForClass(Task);
TaskSchema.index({ workspaceId: 1, projectId: 1, statusType: 1, position: 1 });
TaskSchema.index({ workspaceId: 1, ownerId: 1, statusType: 1 });
TaskSchema.index({ workspaceId: 1, dueDate: 1 });
