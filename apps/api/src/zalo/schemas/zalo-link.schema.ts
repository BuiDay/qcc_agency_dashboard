import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ZaloLinkKind } from '@qcc/shared';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ZaloLinkDocument = HydratedDocument<ZaloLink>;

/** Liên kết đã xác nhận: tài khoản ↔ chat Zalo cá nhân, hoặc dự án ↔ nhóm Zalo */
@Schema({ timestamps: true, versionKey: false })
export class ZaloLink {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace', index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(ZaloLinkKind), required: true })
  kind!: ZaloLinkKind;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  userId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Project' })
  projectId?: Types.ObjectId;

  /** chat_id phía Zalo (cá nhân hoặc nhóm) */
  @Prop({ type: String, required: true, index: true })
  chatId!: string;

  /** Tên hiển thị Zalo / tên nhóm (để người dùng nhận ra) */
  @Prop({ type: String, default: '' })
  displayName!: string;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  linkedBy?: Types.ObjectId;
}

export const ZaloLinkSchema = SchemaFactory.createForClass(ZaloLink);
// Mỗi tài khoản / dự án chỉ 1 liên kết trong workspace
ZaloLinkSchema.index({ workspaceId: 1, kind: 1, userId: 1, projectId: 1 }, { unique: true });

/** Mã kết nối tạm (6 số), tự xoá khi hết hạn */
@Schema({ timestamps: true, versionKey: false })
export class ZaloLinkCode {
  @Prop({ type: String, required: true, unique: true })
  code!: string;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace' })
  workspaceId!: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(ZaloLinkKind), required: true })
  kind!: ZaloLinkKind;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' })
  userId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Project' })
  projectId?: Types.ObjectId;

  /** Người tạo mã */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  createdBy!: Types.ObjectId;

  @Prop({ type: Date, required: true })
  expiresAt!: Date;
}

export const ZaloLinkCodeSchema = SchemaFactory.createForClass(ZaloLinkCode);
ZaloLinkCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
