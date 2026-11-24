import { Transform } from 'class-transformer';
import { TaskType } from '@qcc/shared';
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
} from 'class-validator';

export class CreateTaskDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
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
}
