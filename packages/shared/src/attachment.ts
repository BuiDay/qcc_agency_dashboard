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

/** Số link tối đa trên 1 task */
export const MAX_TASK_ATTACHMENTS = 50;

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
