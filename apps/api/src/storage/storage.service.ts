import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ErrorCode } from '@qcc/shared';
import { randomUUID } from 'crypto';

/**
 * Kho tệp S3 (AWS S3 hoặc dịch vụ tương thích như Cloudflare R2 – đặt S3_ENDPOINT).
 * Bucket để PRIVATE: trình duyệt tải lên/tải xuống bằng link ký tạm (presigned), API không chuyển tiếp dữ liệu.
 */
@Injectable()
export class StorageService {
  private client?: S3Client;

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return Boolean(this.config.get<string>('S3_BUCKET') && this.config.get<string>('S3_ACCESS_KEY_ID') && this.config.get<string>('S3_SECRET_ACCESS_KEY'));
  }

  private get bucket(): string {
    return this.config.get<string>('S3_BUCKET') ?? '';
  }

  private s3(): S3Client {
    if (!this.enabled) throw new ServiceUnavailableException(ErrorCode.StorageNotConfigured);
    const endpoint = this.config.get<string>('S3_ENDPOINT') || undefined;
    this.client ??= new S3Client({
      region: this.config.get<string>('S3_REGION') || 'auto',
      ...(endpoint ? { endpoint } : {}),
      forcePathStyle: this.config.get<string>('S3_FORCE_PATH_STYLE') === 'true',
      credentials: {
        accessKeyId: this.config.get<string>('S3_ACCESS_KEY_ID') ?? '',
        secretAccessKey: this.config.get<string>('S3_SECRET_ACCESS_KEY') ?? '',
      },
    });
    return this.client;
  }

  /** Khoá tệp: ws/<workspace>/p/<project>/<yyyy-mm>/<uuid>-<tên an toàn> */
  buildKey(workspaceId: string, projectId: string, fileName: string): string {
    const month = new Date().toISOString().slice(0, 7);
    const safe =
      fileName
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .replace(/[^a-zA-Z0-9._-]+/g, '-')
        .replace(/-+/g, '-')
        .slice(-80) || 'file';
    const prefix = (this.config.get<string>('S3_KEY_PREFIX') ?? '').replace(/^\/+|\/+$/g, '');
    return `${prefix ? `${prefix}/` : ''}ws/${workspaceId}/p/${projectId}/${month}/${randomUUID()}-${safe}`;
  }

  /** Link ký để trình duyệt PUT tệp thẳng lên S3 (10 phút). Ký kèm Content-Type để không đổi được loại tệp. */
  presignUpload(key: string, mimeType: string): Promise<string> {
    return getSignedUrl(this.s3(), new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: mimeType }), { expiresIn: 600 });
  }

  /** Link ký để xem/tải tệp (1 giờ). inline = xem trên trình duyệt (ảnh, PDF), ngược lại tải về. */
  presignDownload(key: string, fileName: string, inline: boolean): Promise<string> {
    const encoded = encodeURIComponent(fileName).replace(/['()]/g, escape);
    return getSignedUrl(
      this.s3(),
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encoded}`,
      }),
      { expiresIn: 3600 },
    );
  }

  /** Kiểm tra tệp đã lên kho: trả dung lượng thật, không có → null */
  async head(key: string): Promise<{ size: number; mimeType?: string } | null> {
    try {
      const result = await this.s3().send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return { size: result.ContentLength ?? 0, mimeType: result.ContentType };
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404 || status === 403) return null;
      throw error;
    }
  }

  async remove(key: string): Promise<void> {
    await this.s3().send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}
