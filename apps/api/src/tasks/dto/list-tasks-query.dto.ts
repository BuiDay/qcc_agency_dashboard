import { Type } from 'class-transformer';
import { TaskStatusType, TaskType } from '@qcc/shared';
import {
  IsDate,
  IsEnum,
  IsMongoId,
  IsOptional,
} from 'class-validator';

export class ListTasksQueryDto {
  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @IsOptional()
  @IsMongoId()
  ownerId?: string;

  /** Task mà người này được chọn làm người duyệt */
  @IsOptional()
  @IsMongoId()
  reviewerId?: string;

  @IsOptional()
  @IsEnum(TaskStatusType)
  statusType?: TaskStatusType;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dueFrom?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dueTo?: Date;

  @IsOptional()
  @IsMongoId()
  cycleId?: string;

  @IsOptional()
  @IsEnum(TaskType)
  taskType?: TaskType;
}
