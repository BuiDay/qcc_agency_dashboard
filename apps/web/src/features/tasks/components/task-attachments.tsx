'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ALLOWED_UPLOAD_MIME_TYPES, AttachmentKind, AttachmentProvider, detectAttachmentProvider, MAX_TASK_ATTACHMENTS } from '@qcc/shared';
import {
  ClipboardList,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  PenTool,
  FolderOpen,
  Link2,
  Loader2,
  Palette,
  Paperclip,
  Plus,
  Presentation,
  Trash2,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { addAttachment, ApiAttachment, listAttachments, removeAttachment } from '@/features/tasks/api/tasks-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toEmbedUrl } from '@/lib/embed-url';
import { getErrorMessage } from '@/lib/errors';
import { LinkPreviewDialog } from './link-preview-dialog';
import { AttachmentFileItem } from './attachment-file-item';
import { ImageLightbox } from '@/components/app/image-lightbox';
import { uploadFile } from '@/features/files/api/files-api';
import { cn } from '@/lib/utils';

/** Biểu tượng + màu theo nguồn link (class viết đủ để Tailwind quét được) */
export const PROVIDER_STYLES: Record<AttachmentProvider, { label: string; icon: LucideIcon; tone: string }> = {
  [AttachmentProvider.GoogleDrive]: { label: 'Google Drive', icon: FolderOpen, tone: 'bg-amber-400 text-amber-950' },
  [AttachmentProvider.GoogleDocs]: { label: 'Google Docs', icon: FileText, tone: 'bg-blue-500 text-white' },
  [AttachmentProvider.GoogleSheets]: { label: 'Google Sheets', icon: FileSpreadsheet, tone: 'bg-emerald-500 text-white' },
  [AttachmentProvider.GoogleSlides]: { label: 'Google Slides', icon: Presentation, tone: 'bg-orange-500 text-white' },
  [AttachmentProvider.GoogleForms]: { label: 'Google Forms', icon: ClipboardList, tone: 'bg-violet-500 text-white' },
  [AttachmentProvider.Figma]: { label: 'Figma', icon: PenTool, tone: 'bg-zinc-900 text-white' },
  [AttachmentProvider.Canva]: { label: 'Canva', icon: Palette, tone: 'bg-cyan-500 text-white' },
  [AttachmentProvider.Other]: { label: 'Liên kết', icon: Link2, tone: 'bg-slate-500 text-white' },
};

/** Tách các link http(s) trong đoạn văn bản dán vào (mỗi dòng / cách nhau bởi khoảng trắng) */
export function extractUrls(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  return [...new Set(found.map((url) => url.replace(/[),.;]+$/, '')))];
}

/** Nguồn link đính kèm: task hoặc dự án (cùng giao diện, khác API) */
export interface AttachmentSource {
  /** Đổi key → tải lại danh sách */
  key: string;
  list: () => Promise<ApiAttachment[]>;
  add: (input: { url: string; name?: string }) => Promise<ApiAttachment>;
  remove: (attachmentId: string) => Promise<unknown>;
  /** Tải tệp lên S3 (chưa hỗ trợ ở nơi khác task thì bỏ trống) */
  upload?: (file: File) => Promise<ApiAttachment>;
}

export const taskAttachmentSource = (taskId: string): AttachmentSource => ({
  key: `task:${taskId}`,
  list: () => listAttachments(taskId),
  add: (input) => addAttachment(taskId, input),
  remove: (attachmentId) => removeAttachment(taskId, attachmentId),
  upload: (file) => uploadFile(file, { taskId }),
});

interface TaskAttachmentsProps {
  /** Task: truyền taskId; nơi khác (dự án): truyền source */
  taskId?: string;
  source?: AttachmentSource;
  /** Tiêu đề mục (mặc định "Tài liệu & link") */
  title?: string;
  /** Được thêm link (Admin, Leader, người phụ trách, người phối hợp; đợt còn mở) */
  canAdd: boolean;
  /** Được gỡ link này không (Admin/Leader: mọi link; người khác: link mình thêm) */
  canRemove: (attachment: ApiAttachment) => boolean;
  /** Báo số link mới để cập nhật thẻ trên bảng */
  onCountChange?: (count: number) => void;
}

/** Danh sách link đính kèm của task + ô dán link */
export function TaskAttachments({ taskId, source: sourceProp, title = 'Tài liệu & link', canAdd, canRemove, onCountChange }: TaskAttachmentsProps) {
  const source = sourceProp ?? taskAttachmentSource(taskId ?? '');
  // Giữ nguồn mới nhất mà không tải lại mỗi lần render
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const [items, setItems] = useState<ApiAttachment[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState('');
  const [preview, setPreview] = useState<(ApiAttachment & { embedUrl: string }) | null>(null);
  const [image, setImage] = useState<{ src: string; name: string; downloadUrl: string } | null>(null);
  const [uploading, setUploading] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const previewStyle = preview ? PROVIDER_STYLES[preview.provider] ?? PROVIDER_STYLES[AttachmentProvider.Other] : null;

  const load = useCallback(() => {
    setError('');
    sourceRef.current
      .list()
      .then(setItems)
      .catch((loadError) => setError(getErrorMessage(loadError)));
  }, [source.key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setItems(null);
    load();
  }, [load]);

  const urls = extractUrls(text);
  const single = urls.length === 1;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!urls.length) return;
    setSaving(true);
    const added: ApiAttachment[] = [];
    let failed = 0;
    // Thêm lần lượt để giữ đúng thứ tự dán
    for (const url of urls) {
      try {
        added.push(await source.add({ url, ...(single && name.trim() ? { name: name.trim() } : {}) }));
      } catch (addError) {
        failed += 1;
        if (failed === 1) toast.error(getErrorMessage(addError));
      }
    }
    setSaving(false);
    if (added.length) {
      const next = [...(items ?? []), ...added];
      setItems(next);
      onCountChange?.(next.length);
      toast.success(added.length === 1 ? 'Đã thêm link' : `Đã thêm ${added.length} link`);
    }
    if (!failed) {
      setText('');
      setName('');
      setAdding(false);
    }
  }

  /** Tải nhiều tệp lần lượt; thêm vào danh sách khi xong từng tệp */
  async function uploadFiles(files: File[]) {
    if (!source.upload || !files.length) return;
    setUploading(files.length);
    let done = 0;
    for (const file of files) {
      try {
        const created = await source.upload(file);
        done += 1;
        setItems((current) => {
          const next = [...(current ?? []), created];
          onCountChange?.(next.length);
          return next;
        });
      } catch (uploadError) {
        toast.error(`${file.name}: ${getErrorMessage(uploadError)}`);
      } finally {
        setUploading((count) => count - 1);
      }
    }
    if (done) toast.success(done === 1 ? 'Đã tải lên 1 tệp' : `Đã tải lên ${done} tệp`);
  }

  async function remove(attachment: ApiAttachment) {
    setRemovingId(attachment._id);
    try {
      await source.remove(attachment._id);
      const next = (items ?? []).filter((item) => item._id !== attachment._id);
      setItems(next);
      onCountChange?.(next.length);
      toast.success('Đã gỡ');
    } catch (removeError) {
      toast.error(getErrorMessage(removeError));
    } finally {
      setRemovingId('');
    }
  }

  const full = (items?.length ?? 0) >= MAX_TASK_ATTACHMENTS;

  return (
    <section className="space-y-2.5" aria-label="Tài liệu và link">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Paperclip className="size-3.5" />
          {title} {items?.length ? <span className="tabular-nums">({items.length})</span> : null}
        </h4>
        {canAdd && !full ? (
          <div className="flex items-center gap-1">
            {source.upload ? (
              <>
                <Button variant="ghost" size="sm" className="h-7 text-primary" disabled={uploading > 0} onClick={() => fileInput.current?.click()}>
                  {uploading ? <Loader2 className="animate-spin" /> : <Upload />}
                  {uploading ? `Đang tải ${uploading} tệp…` : 'Tải tệp'}
                </Button>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  accept={ALLOWED_UPLOAD_MIME_TYPES.join(',')}
                  className="hidden"
                  onChange={(event) => {
                    void uploadFiles(Array.from(event.target.files ?? []));
                    event.target.value = '';
                  }}
                />
              </>
            ) : null}
            {!adding ? (
              <Button variant="ghost" size="sm" className="h-7 text-primary" onClick={() => setAdding(true)}>
                <Plus />Thêm link
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="text-sm text-danger">
          Không tải được link: {error}{' '}
          <button type="button" className="font-semibold underline" onClick={load}>Thử lại</button>
        </p>
      ) : items === null ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Đang tải…</p>
      ) : items.length ? (
        <ul className="space-y-1.5">
          {items.map((item) => {
            if (item.kind === AttachmentKind.File) {
              return (
                <AttachmentFileItem
                  key={item._id}
                  item={item}
                  canRemove={canRemove(item)}
                  removing={removingId === item._id}
                  onRemove={() => void remove(item)}
                  onPreviewImage={setImage}
                />
              );
            }
            const style = PROVIDER_STYLES[item.provider] ?? PROVIDER_STYLES[AttachmentProvider.Other];
            const embedUrl = toEmbedUrl(item.url);
            return (
              <li key={item._id} className="group flex items-center gap-3 rounded-xl border bg-card p-2 pr-1.5 transition hover:border-primary/30">
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', style.tone)}>
                  <style.icon className="size-4" />
                </span>
                {/* Bấm tên: xem nhanh trong app nếu nhúng được, không thì mở tab mới */}
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1"
                  title={embedUrl ? 'Xem nhanh trong app' : item.url}
                  onClick={(event) => {
                    if (!embedUrl) return;
                    event.preventDefault();
                    setPreview({ ...item, embedUrl });
                  }}
                >
                  <span className="block truncate text-sm font-semibold hover:text-primary">{item.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{style.label} · {new URL(item.url).hostname}</span>
                </a>
                {embedUrl ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-primary"
                    aria-label={`Xem nhanh ${item.name}`}
                    title="Xem nhanh"
                    onClick={() => setPreview({ ...item, embedUrl })}
                  >
                    <Eye />
                  </Button>
                ) : null}
                <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" asChild>
                  <a href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Mở ${item.name} trong tab mới`} title="Mở trong tab mới"><ExternalLink /></a>
                </Button>
                {canRemove(item) ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-danger"
                    aria-label={`Gỡ ${item.name}`}
                    disabled={removingId === item._id}
                    onClick={() => void remove(item)}
                  >
                    {removingId === item._id ? <Loader2 className="animate-spin" /> : <Trash2 />}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : !adding ? (
        <p className="rounded-xl border border-dashed px-3 py-3 text-center text-xs text-muted-foreground">
          Chưa có tài liệu nào.{canAdd ? (source.upload ? ' Tải ảnh/tệp (tối đa 20 MB) hoặc dán link Google Drive, Docs, Sheets…' : ' Dán link Google Drive, Docs, Sheets… để cả team mở nhanh.') : ''}
        </p>
      ) : null}

      {adding ? (
        <form onSubmit={submit} className="space-y-2 rounded-xl border border-primary/20 bg-accent/40 p-3">
          <Textarea
            autoFocus
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'Dán 1 hoặc nhiều link, mỗi link một dòng\nhttps://drive.google.com/…\nhttps://docs.google.com/spreadsheets/…'}
            className="bg-card"
          />
          {single ? (
            <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} placeholder="Tên hiển thị (không bắt buộc), VD: Brief tháng 12" className="bg-card" />
          ) : null}
          {urls.length ? (
            <div className="flex flex-wrap gap-1.5">
              {urls.map((url) => {
                const style = PROVIDER_STYLES[detectAttachmentProvider(url)];
                return (
                  <span key={url} className={cn('inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold', style.tone)}>
                    <style.icon className="size-3" />{style.label}
                  </span>
                );
              })}
            </div>
          ) : text.trim() ? (
            <p className="text-xs text-danger">Chưa thấy link hợp lệ – link cần bắt đầu bằng http:// hoặc https://</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => { setAdding(false); setText(''); setName(''); }}>
              Hủy
            </Button>
            <Button type="submit" size="sm" disabled={saving || !urls.length}>
              {saving ? <Loader2 className="animate-spin" /> : <Plus />}
              {urls.length > 1 ? `Thêm ${urls.length} link` : 'Thêm link'}
            </Button>
          </div>
        </form>
      ) : null}

      <LinkPreviewDialog
        link={preview}
        providerLabel={previewStyle?.label ?? ''}
        providerIcon={
          previewStyle ? (
            <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', previewStyle.tone)}>
              <previewStyle.icon className="size-4" />
            </span>
          ) : null
        }
        onClose={() => setPreview(null)}
      />
      <ImageLightbox image={image} onClose={() => setImage(null)} />
    </section>
  );
}
