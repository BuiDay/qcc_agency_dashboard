import { Type } from 'class-transformer';
import {
  IsDate,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RequestCycleDelayDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}

export class ReviewCycleDelayDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class SetCycleAcceptanceDateDto {
  @Type(() => Date)
  @IsDate()
  acceptanceDueDate!: Date;
}

export class AcceptProjectCycleDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
