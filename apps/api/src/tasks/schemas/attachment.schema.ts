import { AttachmentKind, AttachmentProvider } from '@qcc/shared';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type AttachmentDocument = HydratedDocument<Attachment>;

/**
 * Đính kèm của task. Hiện chỉ có link (Google Drive/Docs/Sheets…);
 * sau này thêm upload file R2 (kind=file, size, version v1/v2) dùng chung collection này.
 */
@Schema({ timestamps: true, versionKey: false })
export class Attachment {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace' })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Client' })
  clientId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Project' })
  projectId!: Types.ObjectId;

  /** Trống = tài liệu của dự án (không thuộc task nào) */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Task' })
  taskId?: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(AttachmentKind), default: AttachmentKind.Link })
  kind!: AttachmentKind;

  @Prop({ type: String, enum: Object.values(AttachmentProvider), default: AttachmentProvider.Other })
  provider!: AttachmentProvider;

  @Prop({ type: String, required: true, trim: true, maxlength: 2000 })
  url!: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 200 })
  name!: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User' })
  createdBy!: Types.ObjectId;
}

export const AttachmentSchema = SchemaFactory.createForClass(Attachment);
AttachmentSchema.index({ workspaceId: 1, taskId: 1, createdAt: 1 });
AttachmentSchema.index({ workspaceId: 1, projectId: 1, taskId: 1, createdAt: 1 });
