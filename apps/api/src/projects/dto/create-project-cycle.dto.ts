import { ContentType, MAX_CYCLE_KPI_TARGET } from '@qcc/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDate,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

/** Mục tiêu KPI 1 loại nội dung (0 = không đặt) */
export class CycleKpiTargetDto {
  @IsEnum(ContentType)
  contentType!: ContentType;

  @IsInt()
  @Min(0)
  @Max(MAX_CYCLE_KPI_TARGET)
  target!: number;
}

export class UpdateCycleKpiTargetsDto {
  @IsArray()
  @ArrayMaxSize(Object.values(ContentType).length)
  @ValidateNested({ each: true })
  @Type(() => CycleKpiTargetDto)
  kpiTargets!: CycleKpiTargetDto[];
}

export class ConfirmCycleKpiDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class CreateProjectCycleDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @Type(() => Date)
  @IsDate()
  startDate!: Date;

  @Type(() => Date)
  @IsDate()
  acceptanceDueDate!: Date;

  /** Mục tiêu KPI: số post / video cần air trong đợt */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(Object.values(ContentType).length)
  @ValidateNested({ each: true })
  @Type(() => CycleKpiTargetDto)
  kpiTargets?: CycleKpiTargetDto[];
}
