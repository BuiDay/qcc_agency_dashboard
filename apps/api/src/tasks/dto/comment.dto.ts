import { MAX_COMMENT_LENGTH } from '@qcc/shared';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCommentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'Nội dung bình luận không được trống' })
  @MaxLength(MAX_COMMENT_LENGTH)
  body!: string;
}
