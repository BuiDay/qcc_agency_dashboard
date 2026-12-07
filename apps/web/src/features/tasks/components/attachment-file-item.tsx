'use client';

import { isImageMimeType } from '@qcc/shared';
import { Download, FileArchive, FileImage, FileSpreadsheet, FileText, Loader2, Presentation, Trash2, type LucideIcon } from 'lucide-react';
import type { ApiAttachment } from '@/features/tasks/api/tasks-api';
import { fileUrl, formatBytes } from '@/features/files/api/files-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Biểu tượng + màu theo loại tệp */
function fileStyle(mimeType = ''): { label: string; icon: LucideIcon; tone: string } {
  if (isImageMimeType(mimeType)) return { label: 'Ảnh', icon: FileImage, tone: 'bg-pink-500 text-white' };
  if (mimeType === 'application/pdf') return { label: 'PDF', icon: FileText, tone: 'bg-red-500 text-white' };
  if (/spreadsheet|ms-excel/.test(mimeType)) return { label: 'Excel', icon: FileSpreadsheet, tone: 'bg-emerald-600 text-white' };
  if (/presentation|powerpoint/.test(mimeType)) return { label: 'PowerPoint', icon: Presentation, tone: 'bg-orange-500 text-white' };
  if (/wordprocessing|msword/.test(mimeType)) return { label: 'Word', icon: FileText, tone: 'bg-blue-600 text-white' };
  if (/zip/.test(mimeType)) return { label: 'ZIP', icon: FileArchive, tone: 'bg-slate-600 text-white' };
  return { label: 'Tệp', icon: FileText, tone: 'bg-slate-500 text-white' };
}

/** 1 tệp đính kèm: ảnh có hình thu nhỏ (bấm xem to), tệp khác mở/tải về */
export function AttachmentFileItem({
  item,
  canRemove,
  removing,
  onRemove,
  onPreviewImage,
}: {
  item: ApiAttachment;
  canRemove: boolean;
  removing: boolean;
  onRemove: () => void;
  onPreviewImage: (image: { src: string; name: string; downloadUrl: string }) => void;
}) {
  const style = fileStyle(item.mimeType);
  const isImage = isImageMimeType(item.mimeType);
  const src = fileUrl(item._id);
  const downloadUrl = fileUrl(item._id, true);
  const open = () => (isImage ? onPreviewImage({ src, name: item.name, downloadUrl }) : window.open(src, '_blank', 'noopener'));

  return (
    <li className="group flex items-center gap-3 rounded-xl border bg-card p-2 pr-1.5 transition hover:border-primary/30">
      <button type="button" onClick={open} className="shrink-0" aria-label={`Xem ${item.name}`}>
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh riêng tư qua API
          <img src={src} alt="" loading="lazy" className="size-9 rounded-lg border object-cover" />
        ) : (
          <span className={cn('grid size-9 place-items-center rounded-lg', style.tone)}>
            <style.icon className="size-4" />
          </span>
        )}
      </button>
      <button type="button" onClick={open} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-sm font-semibold hover:text-primary">{item.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {style.label}
          {item.size ? ` · ${formatBytes(item.size)}` : ''}
        </span>
      </button>
      <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" asChild>
        <a href={downloadUrl} aria-label={`Tải ${item.name}`} title="Tải về"><Download /></a>
      </Button>
      {canRemove ? (
        <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-danger" aria-label={`Gỡ ${item.name}`} disabled={removing} onClick={onRemove}>
          {removing ? <Loader2 className="animate-spin" /> : <Trash2 />}
        </Button>
      ) : null}
    </li>
  );
}
