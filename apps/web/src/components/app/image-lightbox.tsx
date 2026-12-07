'use client';

import { Download } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

/** Xem ảnh phóng to (đính kèm, ảnh trong mô tả/bình luận) */
export function ImageLightbox({
  image,
  onClose,
}: {
  image: { src: string; name?: string; downloadUrl?: string } | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(image)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[95vh] w-auto max-w-[95vw] gap-2 p-2 sm:max-w-[90vw]">
        <DialogTitle className="sr-only">{image?.name || 'Ảnh'}</DialogTitle>
        {image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- ảnh riêng tư qua API, không tối ưu bằng next/image */}
            <img src={image.src} alt={image.name ?? ''} className="max-h-[85vh] max-w-full rounded-lg object-contain" />
            <div className="flex items-center gap-2 px-1 pb-1 text-sm">
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{image.name}</span>
              <a href={image.downloadUrl ?? image.src} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline" download>
                <Download className="size-4" />Tải về
              </a>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
