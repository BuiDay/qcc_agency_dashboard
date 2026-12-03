import { Type } from 'class-transformer';
import { IsDate, IsMongoId, IsOptional } from 'class-validator';

/** Lịch tổng: khoảng ngày (tối đa ~2 tháng) + lọc tuỳ chọn */
export class CalendarQueryDto {
  @Type(() => Date)
  @IsDate()
  from!: Date;

  @Type(() => Date)
  @IsDate()
  to!: Date;

  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @IsOptional()
  @IsMongoId()
  ownerId?: string;
}
