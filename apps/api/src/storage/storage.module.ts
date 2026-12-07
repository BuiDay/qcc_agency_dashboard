import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service';

/** Kho tệp S3 dùng chung (task, bình luận, sau này tài liệu dự án / portal khách) */
@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
