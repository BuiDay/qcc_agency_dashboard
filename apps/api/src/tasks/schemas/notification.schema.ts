import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

@Schema({ timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class Notification {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace', index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User', index: true })
  userId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Task', index: true })
  taskId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Project', index: true })
  projectId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'ProjectCycle', index: true })
  projectCycleId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Activity', index: true })
  activityId?: Types.ObjectId;

  /** Khách hàng tiềm năng (thông báo brief mới) */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Lead' })
  leadId?: Types.ObjectId;

  /** Người gây ra thông báo (giao việc, duyệt, bình luận…) */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  actorId?: Types.ObjectId;

  @Prop({ type: String, required: true })
  type!: string;

  @Prop({ type: String, required: true })
  title!: string;

  @Prop({ type: String, default: '' })
  body!: string;

  @Prop({ type: Date })
  readAt?: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ workspaceId: 1, userId: 1, createdAt: -1 });
NotificationSchema.index({ workspaceId: 1, userId: 1, readAt: 1 });
