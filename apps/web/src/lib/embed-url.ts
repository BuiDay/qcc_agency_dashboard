// Chuyển link Google Drive/Docs/Sheets/Slides/Forms, Figma… sang link nhúng (iframe) để xem nhanh trong app.
// Chỉ dùng chế độ XEM: sửa trong iframe hay lỗi do trình duyệt chặn cookie bên thứ ba → sửa thì mở tab Google.
import { AttachmentProvider, detectAttachmentProvider } from '@qcc/shared';

/** Lấy id tài liệu Google từ đường dẫn dạng /<loại>/d/<id>/… */
function docId(path: string, type: string): string | null {
  const match = path.match(new RegExp(`/${type}/d/([a-zA-Z0-9_-]+)`));
  return match?.[1] ?? null;
}

/** Link nhúng để xem trước; null nếu nguồn không hỗ trợ nhúng (khi đó mở tab mới) */
export function toEmbedUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const path = parsed.pathname;
  const provider = detectAttachmentProvider(url);

  switch (provider) {
    case AttachmentProvider.GoogleDocs: {
      const id = docId(path, 'document');
      return id ? `https://docs.google.com/document/d/${id}/preview` : null;
    }
    case AttachmentProvider.GoogleSheets: {
      const id = docId(path, 'spreadsheets');
      if (!id) return null;
      // Giữ tab (gid) đang mở nếu link có
      const gid = parsed.searchParams.get('gid') ?? parsed.hash.match(/gid=(\d+)/)?.[1];
      return `https://docs.google.com/spreadsheets/d/${id}/preview${gid ? `?gid=${gid}` : ''}`;
    }
    case AttachmentProvider.GoogleSlides: {
      const id = docId(path, 'presentation');
      return id ? `https://docs.google.com/presentation/d/${id}/embed` : null;
    }
    case AttachmentProvider.GoogleForms: {
      // Link rút gọn forms.gle không nhúng được (phải chuyển hướng)
      const match = path.match(/\/forms\/d\/(e\/)?([a-zA-Z0-9_-]+)/);
      if (!match) return null;
      return `https://docs.google.com/forms/d/${match[1] ?? ''}${match[2]}/viewform?embedded=true`;
    }
    case AttachmentProvider.GoogleDrive: {
      // Thư mục: /drive/folders/<id> hoặc /drive/u/0/folders/<id>
      const folder = path.match(/\/folders\/([a-zA-Z0-9_-]+)/)?.[1];
      if (folder) return `https://drive.google.com/embeddedfolderview?id=${folder}#grid`;
      // File: /file/d/<id>/… hoặc /open?id=<id>
      const file = docId(path, 'file') ?? parsed.searchParams.get('id');
      if (file) return `https://drive.google.com/file/d/${file}/preview`;
      return null;
    }
    case AttachmentProvider.Figma:
      return `https://www.figma.com/embed?embed_host=qcc&url=${encodeURIComponent(url)}`;
    case AttachmentProvider.Canva:
      // Canva chỉ nhúng được link "xem" (design/<id>/…/view)
      return path.includes('/view') ? `${parsed.origin}${path}?embed` : null;
    default:
      return null;
  }
}
