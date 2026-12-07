import type { ZaloIncoming } from './zalo.service';

type Json = Record<string, unknown>;
const obj = (value: unknown): Json => (value && typeof value === 'object' ? (value as Json) : {});
const str = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

/**
 * Chuẩn hoá dữ liệu webhook Zalo Bot thành { chatId, isGroup, text, … }.
 * Viết phòng thủ: chấp nhận cả dạng { result: { message } } lẫn { message } vì định dạng có thể khác giữa các phiên bản.
 * Không đọc được → null (bỏ qua).
 */
export function parseZaloUpdate(body: unknown): ZaloIncoming | null {
  const root = obj(body);
  const update = root.result ? obj(root.result) : root;
  const message = obj(update.message);
  const chat = obj(message.chat);
  const from = obj(message.from ?? message.sender);
  const chatId = str(chat.id);
  const text = str(message.text).trim();
  if (!chatId) return null;
  const chatType = str(chat.chat_type ?? chat.type).toUpperCase();
  return {
    chatId,
    isGroup: chatType.includes('GROUP') || (Boolean(str(from.id)) && str(from.id) !== chatId && chatType !== 'PRIVATE'),
    text,
    senderName: str(from.display_name ?? from.name) || 'Zalo',
    chatName: str(chat.display_name ?? chat.title ?? chat.name) || 'Nhóm Zalo',
  };
}
