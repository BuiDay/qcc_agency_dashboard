/** Loại đính kèm: hiện chỉ có link; `file` dành cho upload lên R2 sau này */
export enum AttachmentKind {
  Link = 'link',
  File = 'file',
}

/** Nguồn của link, nhận diện từ URL để hiện biểu tượng/màu */
export enum AttachmentProvider {
  GoogleDrive = 'google_drive',
  GoogleDocs = 'google_docs',
  GoogleSheets = 'google_sheets',
  GoogleSlides = 'google_slides',
  GoogleForms = 'google_forms',
  Figma = 'figma',
  Canva = 'canva',
  Other = 'other',
}

/** Số đính kèm (link + tệp) tối đa trên 1 task */
export const MAX_TASK_ATTACHMENTS = 50;

/** Dung lượng tối đa 1 tệp tải lên (20 MB) – video nặng nên dùng link Drive */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Loại tệp được tải lên: ảnh, PDF, Office, nén */
export const ALLOWED_UPLOAD_MIME_TYPES: string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
];

/** Ảnh hiển thị trực tiếp (xem trước, chèn vào nội dung) */
export const isImageMimeType = (mimeType?: string) => Boolean(mimeType && /^image\/(jpeg|png|webp|gif)$/.test(mimeType));

/** Nhận diện nguồn link (dùng chung API và web) */
export function detectAttachmentProvider(url: string): AttachmentProvider {
  let host = '';
  let path = '';
  try {
    const parsed = new URL(url);
    host = parsed.hostname.toLowerCase();
    path = parsed.pathname.toLowerCase();
  } catch {
    return AttachmentProvider.Other;
  }
  if (host === 'docs.google.com') {
    if (path.startsWith('/spreadsheets')) return AttachmentProvider.GoogleSheets;
    if (path.startsWith('/presentation')) return AttachmentProvider.GoogleSlides;
    if (path.startsWith('/forms')) return AttachmentProvider.GoogleForms;
    if (path.startsWith('/document')) return AttachmentProvider.GoogleDocs;
    return AttachmentProvider.GoogleDrive;
  }
  if (host === 'drive.google.com') return AttachmentProvider.GoogleDrive;
  if (host === 'sheets.google.com') return AttachmentProvider.GoogleSheets;
  if (host === 'forms.gle') return AttachmentProvider.GoogleForms;
  if (host.endsWith('figma.com')) return AttachmentProvider.Figma;
  if (host.endsWith('canva.com')) return AttachmentProvider.Canva;
  return AttachmentProvider.Other;
}
