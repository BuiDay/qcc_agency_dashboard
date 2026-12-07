import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ZaloBotClient } from './zalo-bot.client';
import { parseZaloUpdate } from './zalo-webhook.parser';
import { ZaloService } from './zalo.service';

/**
 * Chế độ máy dev: Zalo không gọi được webhook vào localhost → tự hỏi tin mới bằng getUpdates (long polling).
 * Bật bằng ZALO_BOT_POLLING=true. KHÔNG dùng trên VPS (dùng webhook); đã đăng ký webhook thì getUpdates không trả tin.
 */
@Injectable()
export class ZaloPollerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ZaloPollerService.name);
  private running = false;

  constructor(
    private readonly bot: ZaloBotClient,
    private readonly zalo: ZaloService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    if (this.config.get<string>('ZALO_BOT_POLLING') !== 'true' || !this.bot.enabled) return;
    this.running = true;
    this.logger.log('Zalo polling đang chạy (chế độ máy dev)');
    void this.loop();
  }

  onModuleDestroy() {
    this.running = false;
  }

  private async loop() {
    while (this.running) {
      const response = await this.bot.call<unknown>('getUpdates', { timeout: 30 });
      if (response.ok && response.result) {
        // Zalo có thể trả 1 update hoặc mảng update
        const updates = Array.isArray(response.result) ? response.result : [response.result];
        for (const update of updates) {
          const message = parseZaloUpdate(update);
          if (!message) continue;
          this.logger.log(`Nhận tin Zalo từ ${message.isGroup ? 'nhóm' : 'chat riêng'} ${message.chatId}`);
          await this.zalo.handleIncoming(message).catch((error) => this.logger.warn(`Xử lý tin Zalo lỗi: ${(error as Error).message}`));
        }
      } else if (response.error_code !== 408) {
        // 408 = hết thời gian chờ, không có tin → hỏi tiếp ngay; lỗi khác → nghỉ 5 giây
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
  }
}
