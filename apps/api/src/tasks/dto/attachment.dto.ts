import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreateAttachmentDto {
  /** Link http(s), VD Google Drive/Docs/Sheets */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'Link phải bắt đầu bằng http:// hoặc https://' })
  @MaxLength(2000)
  url!: string;

  /** Tên hiển thị; bỏ trống thì dùng tên theo nguồn (VD "Google Sheets") */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(200)
  name?: string;
}
