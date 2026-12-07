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

## Tin task mới (dạng thẻ chi tiết)
Khi được giao task (tạo mới hoặc đổi người phụ trách), tin Zalo cá nhân có: 📌 tên task, 📁 dự án, 👤 phụ trách,
🎬 lịch lên bài · post/video, 🕒 giờ air, 📅 hạn, ✍️ người giao, 📝 mô tả ngắn (≤160 ký tự), gợi ý Tiếp nhận/Báo bận và link mở task.
Tin nhóm dự án "🆕 Việc mới" kèm các dòng tương tự (bỏ tên dự án). Thông báo trên web giữ câu ngắn như cũ. Mã: `ZaloService.taskDetail`.

## Biết tin đã tới và đã mở chưa (`zaloDeliveries`)
- Mỗi tin Zalo cá nhân ghi 1 dòng nhật ký: **Đã gửi** (Zalo nhận tin), **Gửi lỗi** (kèm lỗi Zalo trả về: bị chặn, token sai…), **Chưa kết nối Zalo**.
- Zalo Bot không báo "đã xem" → "**Đã mở**" = người nhận bấm link trong tin (link có `?z=<id>`); mở link đồng thời đánh dấu thông báo web đã đọc.
- Xem: chi tiết task → mục "Tin Zalo" (mỗi người 1 dòng, tin gần nhất). Admin: trang Thông báo → "Kiểm tra kết nối bot" → danh sách nhân sự chưa kết nối.
- Nhật ký tự xoá sau 120 ngày.

## Nhắc việc tự động (`apps/api/src/reminders/`)
Chạy bằng `@nestjs/schedule` theo giờ VN, mỗi mốc chỉ gửi 1 lần (collection `reminderLogs`, tự xoá sau 60 ngày):
- **8:00** bản tin sáng qua Zalo cá nhân (chỉ người đã kết nối): việc đến hạn hôm nay, quá hạn, chờ tiếp nhận, bài chờ mình duyệt. Không có việc thì không gửi.
- **16:00** `task.due_soon`: task đến hạn ngày mai mà chưa nộp duyệt → người phụ trách.
- **9:00** `task.overdue_escalated`: quá hạn 1 ngày → Leader; quá hạn 3 ngày → người giám sát (không có giám sát thì Admin). Task báo bận bỏ qua.
- **Mỗi 30 phút (8h–20h)**: giao 4 giờ chưa tiếp nhận → nhắc người phụ trách (`task.acceptance_reminder`); 24 giờ → báo Leader (`task.acceptance_overdue`). Mốc tính từ `task.assignedAt`.
Chỉ xét task chưa xong thuộc đợt đang chạy. Các thông báo này vừa hiện trên web vừa gửi Zalo.
Thử nhanh trên máy dev: tạm đổi biểu thức `@Cron` trong `reminders.service.ts` thành `*/1 * * * *` (đừng commit), hoặc chờ đến mốc giờ.
