'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import { Bold, Heading2, ImagePlus, Italic, Link2, List, ListOrdered, Loader2, Quote, Strikethrough, Underline } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { getErrorMessage } from '@/lib/errors';
import { isRichTextEmpty, RICH_TEXT_CLASS, toEditorHtml } from '@/lib/rich-text';
import { cn } from '@/lib/utils';

interface RichTextEditorProps {
  value: string;
  /** HTML; trống (không chữ, không ảnh) → '' */
  onChange: (html: string) => void;
  placeholder?: string;
  /** Tải ảnh lên, trả về src (link /files/:id). Không truyền = không chèn ảnh */
  onUploadImage?: (file: File) => Promise<string>;
  /** Ctrl/⌘ + Enter (gửi bình luận) */
  onSubmit?: () => void;
  /** Gọn cho bình luận: ít nút hơn, thấp hơn */
  compact?: boolean;
  className?: string;
  disabled?: boolean;
  id?: string;
}

/**
 * Soạn nội dung định dạng (Tiptap): đậm, nghiêng, gạch chân, tiêu đề, danh sách, trích dẫn, link, ảnh.
 * Dán / kéo thả ảnh vào là tự tải lên. Backend làm sạch HTML trước khi lưu.
 */
export function RichTextEditor({ value, onChange, placeholder, onUploadImage, onSubmit, compact, className, disabled, id }: RichTextEditorProps) {
  const [uploading, setUploading] = useState(0);
  const lastEmitted = useRef(value);
  // Giữ hàm mới nhất cho các handler của editor (tạo 1 lần)
  const handlers = useRef({ onChange, onUploadImage, onSubmit });
  handlers.current = { onChange, onUploadImage, onSubmit };
  // Handler dán/kéo thả được tạo ở lần render đầu → đọc editor qua ref
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
      }),
      Image.configure({ inline: false }),
      Placeholder.configure({ placeholder: placeholder ?? '' }),
    ],
    content: toEditorHtml(value),
    editorProps: {
      attributes: {
        ...(id ? { id } : {}),
        class: cn(RICH_TEXT_CLASS, 'outline-none px-3 py-2', compact ? 'min-h-[44px] max-h-60 overflow-y-auto' : 'min-h-[140px]'),
      },
      handlePaste: (_view, event) => insertImages(Array.from(event.clipboardData?.files ?? [])),
      handleDrop: (_view, event, _slice, moved) => !moved && insertImages(Array.from((event as DragEvent).dataTransfer?.files ?? [])),
      handleKeyDown: (_view, event) => {
        if (handlers.current.onSubmit && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          handlers.current.onSubmit();
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: current }) => {
      const html = current.getHTML();
      const next = isRichTextEmpty(html) ? '' : html;
      lastEmitted.current = next;
      handlers.current.onChange(next);
    },
  });

  editorRef.current = editor;

  // Giá trị đổi từ ngoài (VD xoá ô bình luận sau khi gửi, mở task khác) → nạp lại
  useEffect(() => {
    if (!editor || value === lastEmitted.current) return;
    lastEmitted.current = value;
    editor.commands.setContent(toEditorHtml(value), { emitUpdate: false });
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  /** Tải ảnh (dán, kéo thả, nút chọn ảnh) rồi chèn vào vị trí con trỏ. Trả true nếu đã xử lý */
  function insertImages(files: File[]): boolean {
    const upload = handlers.current.onUploadImage;
    const images = files.filter((file) => file.type.startsWith('image/'));
    if (!upload || !images.length) return false;
    for (const file of images) {
      setUploading((count) => count + 1);
      upload(file)
        .then((src) => editorRef.current?.chain().focus().setImage({ src, alt: file.name }).run())
        .catch((error) => toast.error(getErrorMessage(error)))
        .finally(() => setUploading((count) => count - 1));
    }
    return true;
  }

  return (
    <div
      className={cn(
        'rounded-xl border bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
        // Chữ mờ gợi ý khi trống
        '[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-muted-foreground [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]',
        disabled && 'opacity-60',
        className,
      )}
    >
      {editor ? <Toolbar editor={editor} compact={compact} canUpload={Boolean(onUploadImage)} uploading={uploading} onPickImages={insertImages} /> : null}
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({
  editor,
  compact,
  canUpload,
  uploading,
  onPickImages,
}: {
  editor: Editor;
  compact?: boolean;
  canUpload: boolean;
  uploading: number;
  onPickImages: (files: File[]) => boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current.isActive('bold'),
      italic: current.isActive('italic'),
      underline: current.isActive('underline'),
      strike: current.isActive('strike'),
      heading: current.isActive('heading', { level: 2 }),
      bullet: current.isActive('bulletList'),
      ordered: current.isActive('orderedList'),
      quote: current.isActive('blockquote'),
      link: current.isActive('link'),
    }),
  });
  const chain = () => editor.chain().focus();

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b px-1.5 py-1">
      <ToolButton label="In đậm (Ctrl+B)" active={state.bold} onClick={() => chain().toggleBold().run()}><Bold /></ToolButton>
      <ToolButton label="In nghiêng (Ctrl+I)" active={state.italic} onClick={() => chain().toggleItalic().run()}><Italic /></ToolButton>
      <ToolButton label="Gạch chân (Ctrl+U)" active={state.underline} onClick={() => chain().toggleUnderline().run()}><Underline /></ToolButton>
      {!compact ? <ToolButton label="Gạch ngang" active={state.strike} onClick={() => chain().toggleStrike().run()}><Strikethrough /></ToolButton> : null}
      <span className="mx-0.5 h-4 w-px bg-border" />
      {!compact ? <ToolButton label="Tiêu đề" active={state.heading} onClick={() => chain().toggleHeading({ level: 2 }).run()}><Heading2 /></ToolButton> : null}
      <ToolButton label="Danh sách chấm" active={state.bullet} onClick={() => chain().toggleBulletList().run()}><List /></ToolButton>
      <ToolButton label="Danh sách số" active={state.ordered} onClick={() => chain().toggleOrderedList().run()}><ListOrdered /></ToolButton>
      {!compact ? <ToolButton label="Trích dẫn" active={state.quote} onClick={() => chain().toggleBlockquote().run()}><Quote /></ToolButton> : null}
      <LinkButton editor={editor} active={state.link} />
      {canUpload ? (
        <>
          <ToolButton label="Chèn ảnh (hoặc dán / kéo thả ảnh vào)" onClick={() => fileInput.current?.click()}>
            {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
          </ToolButton>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            className="hidden"
            onChange={(event) => {
              onPickImages(Array.from(event.target.files ?? []));
              event.target.value = '';
            }}
          />
        </>
      ) : null}
      {uploading ? <span className="ml-1 text-xs text-muted-foreground">Đang tải {uploading} ảnh…</span> : null}
    </div>
  );
}

function ToolButton({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      type="button"
      size="icon-xs"
      variant="ghost"
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={cn('size-7 [&_svg]:size-3.5', active && 'bg-primary/10 text-primary')}
      // Giữ vùng chọn trong editor khi bấm nút
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

/** Chèn / sửa / gỡ link cho đoạn đang chọn */
function LinkButton({ editor, active }: { editor: Editor; active: boolean }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');

  function apply() {
    const value = url.trim();
    const chain = editor.chain().focus().extendMarkRange('link');
    if (!value) chain.unsetLink().run();
    else {
      const href = /^(https?:|mailto:|tel:)/i.test(value) ? value : `https://${value}`;
      // Chưa chọn chữ → chèn chính link làm chữ
      if (editor.state.selection.empty && !active) editor.chain().focus().insertContent({ type: 'text', text: value, marks: [{ type: 'link', attrs: { href } }] }).run();
      else chain.setLink({ href }).run();
    }
    setOpen(false);
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setUrl((editor.getAttributes('link').href as string | undefined) ?? '');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          title="Chèn link"
          aria-label="Chèn link"
          className={cn('size-7 [&_svg]:size-3.5', active && 'bg-primary/10 text-primary')}
          onMouseDown={(event) => event.preventDefault()}
        >
          <Link2 />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2 p-3" align="start">
        <Input
          autoFocus
          placeholder="Dán link, VD https://drive.google.com/…"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              apply();
            }
          }}
        />
        <div className="flex justify-end gap-2">
          {active ? (
            <Button type="button" size="xs" variant="ghost" onClick={() => { setUrl(''); editor.chain().focus().extendMarkRange('link').unsetLink().run(); setOpen(false); }}>
              Gỡ link
            </Button>
          ) : null}
          <Button type="button" size="xs" onClick={apply}>Lưu</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
