import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';

/** Xin link tải tệp lên S3 */
export class CreateUploadDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;

  @IsString()
  @MaxLength(150)
  mimeType!: string;

  /** Dung lượng (byte) – quá MAX_UPLOAD_BYTES → FILE_TOO_LARGE; kiểm tra lại trên S3 khi xác nhận */
  @IsInt()
  @Min(1)
  size!: number;

  /** true = ảnh chèn trong mô tả/bình luận (không hiện ở danh sách đính kèm) */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  inline?: boolean;
}
