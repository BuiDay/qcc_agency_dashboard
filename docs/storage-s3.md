# Lưu ảnh / tệp trên AWS S3

Tệp đính kèm task, ảnh chèn trong mô tả và bình luận được lưu trên S3. Bucket để **private**:
- Tải lên: web xin API link ký tạm (10 phút) → trình duyệt `PUT` thẳng lên S3 → báo API xác nhận.
- Xem: `<web>/dashboard/api/files/<id>` → API kiểm tra quyền → chuyển hướng tới link ký tạm (1 giờ).
- Giới hạn 20 MB/tệp; nhận ảnh (JPG, PNG, WebP, GIF), PDF, Word, Excel, PowerPoint, ZIP, TXT. Video nặng: dùng link Drive.
- Tệp tải dở quá 24 giờ tự dọn lúc 3:00 sáng.

## 1. Bucket
- Giữ **Block all public access = ON** (không cần public).
- Vùng gần VN: `ap-southeast-1` (Singapore).

## 2. CORS của bucket (bắt buộc – trình duyệt PUT trực tiếp)
S3 → bucket → Permissions → Cross-origin resource sharing (CORS):
```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://ten-mien-cua-ban.vn"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

## 3. IAM user chỉ có quyền trên bucket này
IAM → Users → tạo user (không cần đăng nhập console) → gắn policy (thay `ten-bucket`):
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::ten-bucket/*"
    }
  ]
}
```
Tạo Access key (loại "Application running outside AWS") → điền vào `.env`.

## 4. `apps/api/.env`
```
S3_BUCKET=ten-bucket
S3_REGION=ap-southeast-1
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
# S3_KEY_PREFIX=qcc-prod      # tuỳ chọn: tách thư mục dev/prod trong cùng bucket
```
Khởi động lại API. Để trống `S3_BUCKET` = tắt tải tệp (vẫn dán link được).

Đổi sang Cloudflare R2 sau này: thêm `S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com`, `S3_REGION=auto` – không sửa code.

## Lỗi thường gặp
- Bấm tải lên báo lỗi ngay, Console trình duyệt có chữ "CORS" → thiếu/sai bước 2 (origin phải khớp đúng, không có `/` cuối).
- "Tải tệp chưa xong" → PUT bị chặn (CORS) hoặc key IAM thiếu quyền `s3:PutObject`.
- Ảnh không hiện sau khi để tab lâu → phiên đăng nhập hết hạn, tải lại trang.
