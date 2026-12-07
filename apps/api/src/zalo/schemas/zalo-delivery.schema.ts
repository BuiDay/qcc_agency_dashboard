import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ZaloDeliveryStatus } from '@qcc/shared';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type ZaloDeliveryDocument = HydratedDocument<ZaloDelivery>;

/**
 * Nhật ký gửi tin Zalo cá nhân: đã gửi / lỗi / chưa kết nối + lúc người nhận bấm mở link.
 * Zalo Bot không báo "đã xem" → "đã mở" = bấm link trong tin (link có ?z=<id>). Tự xoá sau 120 ngày.
 */
@Schema({ collection: 'zaloDeliveries', timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class ZaloDelivery {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace' })
  workspaceId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'User' })
  userId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Task' })
  taskId?: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Project' })
  projectId?: Types.ObjectId;

  /** Thông báo web tương ứng – mở link Zalo thì đánh dấu đã đọc luôn */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Notification' })
  notificationId?: Types.ObjectId;

  /** Loại thông báo (task.created…) hoặc zalo.digest */
  @Prop({ type: String, required: true })
  type!: string;

  @Prop({ type: String, enum: Object.values(ZaloDeliveryStatus), required: true })
  status!: ZaloDeliveryStatus;

  @Prop({ type: String })
  error?: string;

  @Prop({ type: Date })
  openedAt?: Date;

  createdAt?: Date;
}

export const ZaloDeliverySchema = SchemaFactory.createForClass(ZaloDelivery);
ZaloDeliverySchema.index({ workspaceId: 1, taskId: 1, createdAt: -1 });
ZaloDeliverySchema.index({ createdAt: 1 }, { expireAfterSeconds: 120 * 24 * 60 * 60 });
