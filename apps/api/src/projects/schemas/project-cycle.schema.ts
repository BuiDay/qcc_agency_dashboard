import {
  CycleDelayStatus,
  ProjectCycleStatus,
  TaskStatusType,
} from '@qcc/shared';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ProjectCycleDocument = HydratedDocument<ProjectCycle>;

@Schema({ _id: true })
export class CycleDelayRequest {
  _id!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, maxlength: 2000 })
  reason!: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User' })
  requestedBy!: Types.ObjectId;

  @Prop({ type: Date, required: true })
  requestedAt!: Date;

  @Prop({
    type: String,
    enum: Object.values(CycleDelayStatus),
    default: CycleDelayStatus.Pending,
  })
  status!: CycleDelayStatus;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  reviewedBy?: Types.ObjectId;

  @Prop({ type: Date })
  reviewedAt?: Date;

  @Prop({ type: String, default: '', maxlength: 2000 })
  reviewNote!: string;

  @Prop({ type: Date, required: true })
  previousAcceptanceDueDate!: Date;

  @Prop({ type: Date })
  newAcceptanceDueDate?: Date;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  dateSetBy?: Types.ObjectId;

  @Prop({ type: Date })
  dateSetAt?: Date;
}

@Schema({ _id: false })
export class CycleStatusCount {
  @Prop({ type: String, enum: Object.values(TaskStatusType), required: true })
  statusType!: TaskStatusType;

  @Prop({ type: Number, required: true })
  count!: number;
}

@Schema({ _id: false })
export class CycleAssigneeCount {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User' })
  userId!: Types.ObjectId;

  @Prop({ type: Number, required: true })
  taskCount!: number;

  @Prop({ type: Number, required: true })
  completedCount!: number;
}

@Schema({ _id: false })
export class CycleReportSnapshot {
  @Prop({ type: Number, required: true })
  taskCount!: number;

  @Prop({ type: Number, required: true })
  completedCount!: number;

  @Prop({ type: Number, required: true })
  overdueCount!: number;

  @Prop({ type: [CycleStatusCount], default: [] })
  statusCounts!: CycleStatusCount[];

  @Prop({ type: [CycleAssigneeCount], default: [] })
  assigneeCounts!: CycleAssigneeCount[];
}

@Schema({ timestamps: true, versionKey: false })
export class ProjectCycle {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace', index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Project', index: true })
  projectId!: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ type: Number, required: true })
  sequence!: number;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User' })
  createdBy!: Types.ObjectId;

  @Prop({ type: Date, required: true })
  startDate!: Date;

  @Prop({ type: Date, required: true })
  acceptanceDueDate!: Date;

  @Prop({
    type: String,
    enum: Object.values(ProjectCycleStatus),
    default: ProjectCycleStatus.Active,
    index: true,
  })
  status!: ProjectCycleStatus;

  @Prop({ type: [CycleDelayRequest], default: [] })
  delayRequests!: CycleDelayRequest[];

  @Prop({ type: Date })
  acceptedAt?: Date;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  acceptedBy?: Types.ObjectId;

  @Prop({ type: String, default: '', maxlength: 2000 })
  acceptanceNote!: string;

  @Prop({ type: CycleReportSnapshot })
  reportSnapshot?: CycleReportSnapshot;
}

export const ProjectCycleSchema = SchemaFactory.createForClass(ProjectCycle);
ProjectCycleSchema.index(
  { workspaceId: 1, projectId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: ProjectCycleStatus.Active },
  },
);
ProjectCycleSchema.index({ workspaceId: 1, projectId: 1, sequence: -1 });
