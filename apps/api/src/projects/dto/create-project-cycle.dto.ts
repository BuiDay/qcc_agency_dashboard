import { Type } from 'class-transformer';
import {
  IsDate,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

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
}
