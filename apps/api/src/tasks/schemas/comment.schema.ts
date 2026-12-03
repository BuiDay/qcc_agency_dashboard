import { CommentVisibility } from '@qcc/shared';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type CommentDocument = HydratedDocument<Comment>;

/** Bình luận trao đổi trong task. visibility=client dành cho cổng khách hàng (giai đoạn sau). */
@Schema({ timestamps: true, versionKey: false })
export class Comment {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace' })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Client' })
  clientId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Project' })
  projectId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Task' })
  taskId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User' })
  authorId!: Types.ObjectId;

  @Prop({ type: String, required: true, maxlength: 5000 })
  body!: string;

  /** Người được @nhắc tên (MVP 1b) */
  @Prop({ type: [SchemaTypes.ObjectId], ref: 'User', default: [] })
  mentions!: Types.ObjectId[];

  @Prop({ type: String, enum: Object.values(CommentVisibility), default: CommentVisibility.Internal })
  visibility!: CommentVisibility;

  /** Đã xoá: ẩn nội dung, giữ bản ghi (không xoá cứng) */
  @Prop({ type: Date })
  deletedAt?: Date;
}

export const CommentSchema = SchemaFactory.createForClass(Comment);
CommentSchema.index({ workspaceId: 1, taskId: 1, createdAt: 1 });
