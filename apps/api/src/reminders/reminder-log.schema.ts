import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Nhật ký nhắc đã gửi – mỗi mốc (VD "quá hạn 1 ngày" của 1 task) chỉ gửi 1 lần. Tự xoá sau 60 ngày. */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class ReminderLog {
  @Prop({ type: String, required: true, unique: true })
  key!: string;
}

export const ReminderLogSchema = SchemaFactory.createForClass(ReminderLog);
ReminderLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });
