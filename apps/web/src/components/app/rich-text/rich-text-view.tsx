'use client';

import { useState, type MouseEvent } from 'react';
import { ImageLightbox } from '@/components/app/image-lightbox';
import { isRichHtml, RICH_TEXT_CLASS } from '@/lib/rich-text';
import { cn } from '@/lib/utils';

/**
 * Hiển thị mô tả / bình luận. HTML đã được backend làm sạch (sanitize-html) trước khi lưu.
 * Dữ liệu cũ dạng văn bản thường → giữ xuống dòng. Bấm ảnh → xem phóng to.
 */
export function RichTextView({ value, className, empty }: { value?: string; className?: string; empty?: string }) {
  const [image, setImage] = useState<{ src: string; name?: string } | null>(null);

  if (!value) return empty ? <p className={cn('text-sm text-muted-foreground', className)}>{empty}</p> : null;
  if (!isRichHtml(value)) return <p className={cn('text-sm break-words whitespace-pre-line', className)}>{value}</p>;

  function onClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLImageElement) setImage({ src: target.src, name: target.alt });
  }

  return (
    <>
      <div
        className={cn(RICH_TEXT_CLASS, '[&_img]:cursor-zoom-in', className)}
        onClick={onClick}
        // Nội dung đã làm sạch ở backend (chỉ cho thẻ định dạng, link http/https, ảnh của hệ thống)
        dangerouslySetInnerHTML={{ __html: value }}
      />
      <ImageLightbox image={image} onClose={() => setImage(null)} />
    </>
  );
}
