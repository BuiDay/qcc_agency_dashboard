/** Bình luận nội bộ hay hiển thị cho khách (cổng khách hàng, giai đoạn sau) */
export enum CommentVisibility {
  Internal = 'internal',
  Client = 'client',
}

/** Độ dài tối đa 1 bình luận */
export const MAX_COMMENT_LENGTH = 5000;
