import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { LeadSource, LeadStatus } from '@qcc/shared';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';

export type LeadDocument = HydratedDocument<Lead>;

/** Ghi chú chăm sóc / lịch sử đổi trạng thái */
@Schema({ _id: true, timestamps: false })
export class LeadNote {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true })
  by!: Types.ObjectId;

  @Prop({ type: String, enum: ['note', 'status'], default: 'note' })
  kind!: 'note' | 'status';

  @Prop({ type: String, required: true, maxlength: 2000 })
  body!: string;

  @Prop({ type: Date, required: true })
  at!: Date;
}
const LeadNoteSchema = SchemaFactory.createForClass(LeadNote);

@Schema({ _id: false })
export class LeadUtm {
  @Prop({ type: String, default: '' }) source!: string;
  @Prop({ type: String, default: '' }) medium!: string;
  @Prop({ type: String, default: '' }) campaign!: string;
}

/** Khách hàng tiềm năng: brief gửi từ landing page (trường giữ nguyên nhãn người dùng chọn trên form) */
@Schema({ timestamps: true, versionKey: false })
export class Lead {
  @Prop({ type: SchemaTypes.ObjectId, required: true, ref: 'Workspace', index: true })
  workspaceId!: Types.ObjectId;

  @Prop({ type: String, enum: Object.values(LeadSource), default: LeadSource.LandingBrief })
  source!: LeadSource;

  @Prop({ type: String, enum: Object.values(LeadStatus), default: LeadStatus.New, index: true })
  status!: LeadStatus;

  // 1. Thông tin chung
  @Prop({ type: String, required: true, trim: true }) brand!: string;
  @Prop({ type: String, default: '', trim: true }) market!: string;
  @Prop({ type: String, required: true, trim: true }) industry!: string;
  @Prop({ type: String, default: '', trim: true }) links!: string;

  // 2. Loại hình & mục tiêu
  @Prop({ type: String, default: '' }) brandType!: string;
  @Prop({ type: [String], default: [] }) goals!: string[];

  // 3. Phạm vi
  @Prop({ type: [String], default: [] }) platforms!: string[];
  @Prop({ type: String, default: '' }) package!: string;
  @Prop({ type: Number }) qVideo?: number;
  @Prop({ type: Number }) qPost?: number;

  // 4. Ngân sách & thời gian
  @Prop({ type: String, default: '' }) budget!: string;
  @Prop({ type: String, default: '' }) timing!: string;

  // 5. Liên hệ
  @Prop({ type: String, required: true, trim: true }) name!: string;
  @Prop({ type: String, required: true, trim: true, index: true }) phone!: string;
  @Prop({ type: String, required: true, trim: true, lowercase: true, index: true }) email!: string;
  @Prop({ type: String, default: '', trim: true }) channel!: string;
  @Prop({ type: String, default: '' }) note!: string;

  // Chăm sóc (Admin)
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User' }) assigneeId?: Types.ObjectId;
  @Prop({ type: [LeadNoteSchema], default: [] }) notes!: LeadNote[];
  @Prop({ type: Date }) contactedAt?: Date;
  @Prop({ type: Date }) closedAt?: Date;

  // Nguồn truy cập (đo hiệu quả quảng cáo)
  @Prop({ type: LeadUtm, default: () => ({}) }) utm!: LeadUtm;
  @Prop({ type: String, default: '' }) pageUrl!: string;
  @Prop({ type: String, default: '' }) ip!: string;
  @Prop({ type: String, default: '' }) userAgent!: string;
}

export const LeadSchema = SchemaFactory.createForClass(Lead);
LeadSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });
