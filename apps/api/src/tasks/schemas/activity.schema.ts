import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, SchemaTypes, Types } from 'mongoose';

export type ActivityDocument = HydratedDocument<Activity>;

@Schema({ timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class Activity {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace', index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Client', index: true })
  clientId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Project', index: true })
  projectId!: Types.ObjectId;

  /** Trống với hoạt động cấp dự án (VD thêm tài liệu dự án) */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Task', index: true })
  taskId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User', index: true })
  actorId!: Types.ObjectId;

  @Prop({ type: String, required: true, index: true })
  type!: string;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  data!: Record<string, unknown>;
}

export const ActivitySchema = SchemaFactory.createForClass(Activity);
ActivitySchema.index({ workspaceId: 1, taskId: 1, createdAt: -1 });
