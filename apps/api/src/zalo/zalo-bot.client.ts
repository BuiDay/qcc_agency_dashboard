import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Phản hồi chung của Zalo Bot HTTP API */
interface ZaloBotResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

/** Zalo giới hạn độ dài tin nhắn – cắt bớt cho an toàn */
const MAX_TEXT = 2000;

/**
 * Gọi Zalo Bot HTTP API (bot.zaloplatforms.com): `{BASE}/bot{TOKEN}/{method}`, POST JSON.
 * MỌI chỗ gọi Zalo nằm ở file này – nếu Zalo đổi định dạng chỉ sửa tại đây.
 * Không cấu hình ZALO_BOT_TOKEN → tắt (không gửi gì, không lỗi).
 */
@Injectable()
export class ZaloBotClient {
  private readonly logger = new Logger(ZaloBotClient.name);

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return Boolean(this.config.get<string>('ZALO_BOT_TOKEN'));
  }

  private url(method: string): string {
    const base = (this.config.get<string>('ZALO_BOT_API_BASE') ?? 'https://bot-api.zaloplatforms.com').replace(/\/+$/, '');
    return `${base}/bot${this.config.get<string>('ZALO_BOT_TOKEN')}/${method}`;
  }

  async call<T>(method: string, body: Record<string, unknown> = {}): Promise<ZaloBotResponse<T>> {
    if (!this.enabled) return { ok: false, description: 'ZALO_BOT_TOKEN chưa cấu hình' };
    try {
      const response = await fetch(this.url(method), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        // getUpdates chờ tin tới 30s → cho phép lâu hơn
        signal: AbortSignal.timeout(method === 'getUpdates' ? 45_000 : 10_000),
      });
      const data = (await response.json().catch(() => ({ ok: false, description: `HTTP ${response.status}` }))) as ZaloBotResponse<T>;
      // Không log token (nằm trong URL)
      if (!data.ok) this.logger.warn(`Zalo ${method} thất bại: ${data.error_code ?? ''} ${data.description ?? ''}`);
      return data;
    } catch (error) {
      this.logger.warn(`Zalo ${method} lỗi kết nối: ${(error as Error).message}`);
      return { ok: false, description: (error as Error).message };
    }
  }

  sendMessage(chatId: string, text: string) {
    return this.call('sendMessage', { chat_id: chatId, text: text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text });
  }

  getMe() {
    return this.call<{ id?: string; account_name?: string; display_name?: string }>('getMe');
  }

  setWebhook(url: string, secretToken: string) {
    return this.call('setWebhook', { url, secret_token: secretToken });
  }
}
