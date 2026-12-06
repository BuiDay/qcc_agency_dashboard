import { LeadStatus } from '@qcc/shared';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsMongoId, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';

export class ListLeadsQueryDto {
  @IsOptional() @IsEnum(LeadStatus) status?: LeadStatus;
  /** Tìm theo thương hiệu, tên, SĐT, email */
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class UpdateLeadDto {
  @IsOptional() @IsEnum(LeadStatus) status?: LeadStatus;
  /** null = bỏ người phụ trách */
  @IsOptional() @ValidateIf((_, value) => value !== null) @IsMongoId() assigneeId?: string | null;
}

export class CreateLeadNoteDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @IsNotEmpty() @MaxLength(2000) body!: string;
}
