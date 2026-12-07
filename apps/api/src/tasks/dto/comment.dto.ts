import { MAX_COMMENT_LENGTH } from '@qcc/shared';
import { Transform } from 'class-transformer';
import { sanitizeRichText } from '../../common/utils/rich-text';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCommentDto {
  /** HTML định dạng (editor) – làm sạch chống XSS; văn bản thường tự đổi sang <p> */
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeRichText(value) : value))
  @IsString()
  @MinLength(1, { message: 'Nội dung bình luận không được trống' })
  @MaxLength(MAX_COMMENT_LENGTH)
  body!: string;
}
