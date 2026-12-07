import sanitizeHtml from 'sanitize-html';

/** Ảnh trong nội dung chỉ được trỏ về tệp của hệ thống (…/api/files/<id>) hoặc https */
const FILE_SRC = /^\/[\w\-/]*\/?api\/files\/[a-f0-9]{24}$/;

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'a', 'img', 'hr'],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'data-file-id'],
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  transformTags: {
    // Link luôn mở tab mới, không lộ trang nguồn
    a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer nofollow' }),
  },
  exclusiveFilter: (frame) => frame.tag === 'img' && !(FILE_SRC.test(frame.attribs.src ?? '') || /^https:\/\//.test(frame.attribs.src ?? '')),
};

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Làm sạch nội dung định dạng (mô tả task, bình luận) trước khi lưu – chống XSS.
 * Văn bản thường (dữ liệu cũ / gửi từ API khác) → đổi thành đoạn <p>, giữ xuống dòng.
 * Không còn chữ và ảnh → chuỗi rỗng.
 */
export function sanitizeRichText(input: unknown): string {
  if (typeof input !== 'string') return '';
  const value = input.trim();
  if (!value) return '';
  const html = /<[a-z][\s\S]*>/i.test(value)
    ? sanitizeHtml(value, OPTIONS)
    : value
        .split(/\n{2,}/)
        .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
        .join('');
  return richTextToPlain(html) || /<img\s/i.test(html) ? html : '';
}

/** Chữ thuần (thông báo, tin Zalo, tìm kiếm): bỏ thẻ, giải mã ký tự, gộp khoảng trắng */
export function richTextToPlain(input?: string): string {
  if (!input) return '';
  return input
    .replace(/<\/(p|h2|h3|li|blockquote|pre)>|<br\s*\/?>/gi, '\n')
    .replace(/<img[^>]*>/gi, ' [ảnh] ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}
