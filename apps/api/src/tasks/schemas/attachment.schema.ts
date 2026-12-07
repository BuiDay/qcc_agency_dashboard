import { AttachmentKind, AttachmentProvider } from '@qcc/shared';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type AttachmentDocument = HydratedDocument<Attachment>;

/**
 * Đính kèm của task / dự án: link (Google Drive/Docs/Sheets…) hoặc tệp tải lên S3 (kind=file).
 * Tệp: trình duyệt PUT thẳng lên S3 bằng link ký → gọi "complete" mới có uploadedAt (chưa có = đang tải, tự dọn sau 24h).
 * inline=true: ảnh chèn trong mô tả/bình luận – không hiện ở danh sách Đính kèm.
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

  // ----- Chỉ với tệp (kind=file) -----
  /** Khoá đối tượng trên S3 */
  @Prop({ type: String })
  storageKey?: string;

  @Prop({ type: String })
  mimeType?: string;

  /** Dung lượng (byte) */
  @Prop({ type: Number })
  size?: number;

  /** Ảnh chèn trong nội dung editor (ẩn khỏi danh sách đính kèm) */
  @Prop({ type: Boolean, default: false })
  inline?: boolean;

  /** Đã tải lên xong (xác nhận có trên S3) */
  @Prop({ type: Date })
  uploadedAt?: Date;

  createdAt?: Date;
}

export const AttachmentSchema = SchemaFactory.createForClass(Attachment);
AttachmentSchema.index({ workspaceId: 1, taskId: 1, createdAt: 1 });
AttachmentSchema.index({ workspaceId: 1, projectId: 1, taskId: 1, createdAt: 1 });
// Dọn tệp tải dở
AttachmentSchema.index({ kind: 1, uploadedAt: 1, createdAt: 1 });
