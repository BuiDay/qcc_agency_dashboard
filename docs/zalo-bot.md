# Thông báo qua Zalo Bot

## Gửi gì, cho ai
| Kênh | Nội dung |
|---|---|
| **Zalo cá nhân** (người đã kết nối) | Chỉ việc CẦN LÀM: được giao task, bài cần duyệt, bị trả về / khách yêu cầu sửa, báo bận, xin dời deadline & kết quả, cần xác nhận dời hạn, xin gia hạn đợt, chốt KPI, brief khách mới (Admin). Danh sách: `ZALO_PERSONAL_NOTIFICATION_TYPES` (packages/shared/src/zalo.ts) |
| **Nhóm Zalo dự án** | Việc mới, bài đã air, khách đã duyệt, nghiệm thu đợt. KHÔNG gửi báo bận / dời deadline / KPI cá nhân |

Mọi thông báo vẫn có trên web; Zalo là kênh gửi thêm. Mỗi tin có link mở đúng task/đợt/khách trên web.

## Cài đặt (1 lần)
1. **Đổi token nếu đã lộ** (VD đã chụp màn hình gửi người khác): vào `https://zalo.me/s/botcreator` → tạo lại token.
2. `.env` của **API** (KHÔNG commit):
   ```
   ZALO_BOT_TOKEN=<token bot>
   ZALO_BOT_WEBHOOK_SECRET=<chuỗi ngẫu nhiên dài, tự đặt>
   ZALO_BOT_CHAT_URL=<link mở chat với bot, lấy trong ứng dụng quản lý bot>
   API_PUBLIC_URL=https://api.ten-mien.vn        # địa chỉ công khai của API (Zalo gọi webhook vào {API_PUBLIC_URL}/api/zalo/webhook)
   WEB_PUBLIC_URL=https://ten-mien.vn/dashboard   # để tin Zalo có link mở web
   # ZALO_BOT_API_BASE=https://bot-api.zaloplatforms.com   (mặc định – chỉ đổi nếu Zalo đổi địa chỉ)
   ```
   Nếu API chỉ chạy nội bộ sau web: đặt `API_PUBLIC_URL=https://ten-mien.vn/dashboard` (Next chuyển tiếp `/dashboard/api/*` tới API).
3. Khởi động lại API → đăng nhập Admin → **Thông báo** → "Quản trị bot":
   - **Kiểm tra kết nối bot** (gọi `getMe`): phải báo "Bot hoạt động".
   - **Đăng ký webhook** (gọi `setWebhook`): để bot nhận được mã kết nối người dùng gửi.

## Người dùng kết nối
- **Cá nhân**: Thông báo → "Kết nối Zalo" → nhận mã 6 số (15 phút) → mở chat với bot, gửi mã → bot trả lời "Đã kết nối".
- **Nhóm dự án** (Leader/Admin): trang dự án → "Kết nối nhóm Zalo" → thêm bot vào nhóm (link mời nhóm trong ứng dụng quản lý bot) → gửi mã vào nhóm.

## ⚠️ Cần kiểm tra khi chạy thật
Tích hợp viết theo Zalo Bot HTTP API dạng `POST {BASE}/bot{TOKEN}/{method}` (`sendMessage {chat_id, text}`, `getMe`, `setWebhook {url, secret_token}`), webhook xác thực bằng header `X-Bot-Api-Secret-Token`, dữ liệu `message.chat.id / chat.chat_type / from.display_name / text`. **Chưa đối chiếu được với tài liệu chính thức** (`bot.zaloplatforms.com/docs`) lúc viết. Nếu "Kiểm tra kết nối" hoặc webhook không chạy:
- Địa chỉ / tên phương thức / tham số: sửa trong `apps/api/src/zalo/zalo-bot.client.ts` (mọi lời gọi Zalo nằm ở đây).
- Tên header bí mật: `apps/api/src/zalo/zalo.controller.ts` (`@Headers('x-bot-api-secret-token')`).
- Cấu trúc dữ liệu webhook: `apps/api/src/zalo/zalo-webhook.parser.ts`.

## Giới hạn hiện tại
- Gửi ngay khi có thông báo, không có hàng đợi/gửi lại khi Zalo lỗi (chỉ ghi log). Khi số lượng lớn: thêm hàng đợi (BullMQ/Redis).
- Chưa có nhắc tự động theo lịch (sắp đến hạn, quá hạn, chưa tiếp nhận) – làm cùng phần cron nhắc việc.
