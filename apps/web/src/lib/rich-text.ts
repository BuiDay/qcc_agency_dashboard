/** Nội dung định dạng (mô tả task, bình luận) lưu dạng HTML đã làm sạch ở backend */

export const isRichHtml = (value?: string) => Boolean(value && /<[a-z][\s\S]*>/i.test(value));

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Dữ liệu cũ dạng văn bản thường → HTML để mở trong editor */
export function toEditorHtml(value?: string): string {
  if (!value) return '';
  if (isRichHtml(value)) return value;
  return value
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Chữ thuần (xem trước 1 dòng, kiểm tra trống) */
export function richTextToPlain(value?: string): string {
  if (!value) return '';
  if (!isRichHtml(value)) return value.trim();
  return value
    .replace(/<\/(p|h2|h3|li|blockquote|pre)>|<br\s*\/?>/gi, '\n')
    .replace(/<img[^>]*>/gi, ' [ảnh] ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Không có chữ và không có ảnh */
export const isRichTextEmpty = (value?: string) => !richTextToPlain(value) && !/<img\s/i.test(value ?? '');

/** Kiểu chữ cho nội dung định dạng (dùng chung editor + khung xem) – chỉ Tailwind */
export const RICH_TEXT_CLASS = [
  'text-sm leading-relaxed break-words',
  '[&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0',
  '[&_h2]:mt-3 [&_h2]:mb-1 [&_h2]:text-base [&_h2]:font-bold [&_h3]:mt-2 [&_h3]:mb-1 [&_h3]:font-semibold',
  '[&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_li>p]:my-0',
  '[&_blockquote]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-primary/30 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground',
  '[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2',
  '[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:text-[13px] [&_pre]:my-2 [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3',
  '[&_img]:my-2 [&_img]:max-h-96 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:border',
  '[&_hr]:my-3',
].join(' ');
