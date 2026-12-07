import { Transform } from 'class-transformer';
import { sanitizeRichText } from '../../common/utils/rich-text';
import { ContentType, TaskType } from '@qcc/shared';
import {
  ArrayUnique,
  IsArray,
  IsDate,
  IsEnum,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class CreateTaskDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  /** HTML định dạng (editor) – làm sạch trước khi lưu; văn bản thường tự đổi sang <p> */
  @IsOptional()
  @Transform(({ value }) => (value === undefined || value === null ? value : sanitizeRichText(value)))
  @IsString()
  @MaxLength(50000)
  description?: string;

  @IsMongoId()
  projectId!: string;

  @IsOptional()
  @IsMongoId()
  clientId?: string;

  /** Task trước trong chuỗi (VD: task brief khi tạo task design). Phải cùng dự án. */
  @IsOptional()
  @IsMongoId()
  previousTaskId?: string;

  @IsMongoId()
  ownerId!: string;

  /** Người duyệt nội bộ (thành viên dự án, khác người phụ trách); null/bỏ trống = Leader duyệt */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsMongoId()
  reviewerId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsMongoId({ each: true })
  collaboratorIds?: string[];

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined
      ? value
      : value instanceof Date
        ? value
        : new Date(value),
  )
  @IsDate()
  dueDate?: Date | null;

  @IsOptional()
  @IsEnum(TaskType)
  taskType?: TaskType;

  @IsOptional()
  @Transform(({ value }) =>
    value === null || value === undefined
      ? value
      : value instanceof Date
        ? value
        : new Date(value),
  )
  @IsDate()
  airAt?: Date | null;

  /** Bắt buộc khi taskType = publication */
  @IsOptional()
  @IsEnum(ContentType)
  contentType?: ContentType | null;
}
