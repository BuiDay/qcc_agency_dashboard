// Tiện ích ngày giờ. "key" = chuỗi YYYY-MM-DD theo giờ máy người dùng (dùng cho input type=date).

const pad = (part: number) => String(part).padStart(2, '0');

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey(): string {
  return localDateKey(new Date());
}

export function tomorrowKey(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return localDateKey(date);
}

/** Ngày cuối của tháng sau (gợi ý hạn nghiệm thu đợt mới) */
export function nextMonthEndKey(): string {
  const date = new Date();
  return localDateKey(new Date(date.getFullYear(), date.getMonth() + 2, 0));
}

/** ISO → YYYY-MM-DD; '' nếu trống/không hợp lệ */
export function toDateKey(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : localDateKey(date);
}

/** ISO → giá trị cho input datetime-local */
export function toDateTimeInput(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${localDateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIso(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Hạn task: lấy 12h trưa để không lệch ngày khi đổi múi giờ */
export const dueDateToIso = (key: string) => (key ? toIso(`${key}T12:00:00`) : undefined);
/** Ngày của đợt: 0h theo giờ máy */
export const cycleDateToIso = (key: string) => (key ? toIso(`${key}T00:00:00`) : undefined);
export const dateTimeToIso = (value: string) => toIso(value);

const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short', year: 'numeric' });
const shortDateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' });
const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });

export const formatDate = (value?: string, empty = 'Chưa đặt') => (value ? dateFormat.format(new Date(value)) : empty);
export const formatShortDate = (value: string) => shortDateFormat.format(new Date(value));
export const formatDateTime = (value?: string, empty = 'Chưa đặt') => (value ? dateTimeFormat.format(new Date(value)) : empty);
export const formatTime = (value: string) => timeFormat.format(new Date(value));

/** YYYY-MM-DD → DD/MM/YYYY */
export function formatDateKey(key: string): string {
  const [year, month, day] = key.split('-');
  return `${day}/${month}/${year}`;
}

/** Số ngày tròn từ thời điểm đến hôm nay (dùng cho "đã chờ khách X ngày") */
export function daysSince(value?: string): number {
  if (!value) return 0;
  const start = new Date(value);
  start.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - start.getTime()) / 86_400_000));
}
