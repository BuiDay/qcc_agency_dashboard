import { LEAD_LIMITS } from '@qcc/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Ô số trên form gửi chuỗi ('' = bỏ trống) */
const toOptionalInt = ({ value }: { value: unknown }) =>
  value === '' || value === null || value === undefined ? undefined : Number(value);

export class BriefUtmDto {
  @IsOptional() @IsString() @MaxLength(LEAD_LIMITS.short) source?: string;
  @IsOptional() @IsString() @MaxLength(LEAD_LIMITS.short) medium?: string;
  @IsOptional() @IsString() @MaxLength(LEAD_LIMITS.short) campaign?: string;
}

/** Brief từ landing page (khớp BriefValues của form 6 bước) */
export class CreateBriefDto {
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(LEAD_LIMITS.short) brand!: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(LEAD_LIMITS.short) market?: string;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(LEAD_LIMITS.short) industry!: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(LEAD_LIMITS.long) links?: string;

  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(LEAD_LIMITS.short) brandType!: string;
  @IsArray() @ArrayMaxSize(LEAD_LIMITS.listItems) @IsString({ each: true }) @MaxLength(LEAD_LIMITS.short, { each: true }) goals!: string[];

  @IsArray() @ArrayMaxSize(LEAD_LIMITS.listItems) @IsString({ each: true }) @MaxLength(LEAD_LIMITS.short, { each: true }) platforms!: string[];
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(LEAD_LIMITS.short) package!: string;
  @IsOptional() @Transform(toOptionalInt) @IsInt() @Min(0) @Max(10000) qVideo?: number;
  @IsOptional() @Transform(toOptionalInt) @IsInt() @Min(0) @Max(10000) qPost?: number;

  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(LEAD_LIMITS.short) budget!: string;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(LEAD_LIMITS.short) timing!: string;

  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(LEAD_LIMITS.short) name!: string;
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(30) phone!: string;
  @Transform(trim) @IsEmail() @MaxLength(LEAD_LIMITS.short) email!: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(LEAD_LIMITS.short) channel?: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(LEAD_LIMITS.long) note?: string;

  /** Ô ẩn chống bot: người thật để trống; bot điền → bỏ qua âm thầm */
  @IsOptional() @IsString() @MaxLength(LEAD_LIMITS.short) website?: string;
  /** Trang gửi + UTM quảng cáo (tuỳ chọn) */
  @IsOptional() @IsString() @MaxLength(LEAD_LIMITS.long) pageUrl?: string;
  @IsOptional() @ValidateNested() @Type(() => BriefUtmDto) utm?: BriefUtmDto;
}
