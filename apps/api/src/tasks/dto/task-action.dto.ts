import { TaskReviewResult } from '@qcc/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class DeclineTaskDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}

export class SubmitTaskDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class ReviewTaskDto {
  @IsEnum(TaskReviewResult)
  result!: TaskReviewResult;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

/** Dời deadline: người thực hiện bắt buộc có lý do; accept=true → nhận việc kèm dời hạn */
export class RescheduleTaskDto {
  @Transform(({ value }) => (value instanceof Date ? value : new Date(value)))
  @IsDate()
  dueDate!: Date;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(1000)
  reason?: string;

  @IsOptional()
  @IsBoolean()
  accept?: boolean;
}

export class ReviewRescheduleDto {
  @IsBoolean()
  approved!: boolean;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/** Xác nhận đã air (aired=false để huỷ xác nhận); url = link bài đã đăng */
export class MarkAiredDto {
  @IsBoolean()
  aired!: boolean;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000)
  url?: string;
}
