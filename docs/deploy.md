# Triển khai lên VPS

Monorepo pnpm: `apps/api` và `apps/web` đều import `@qcc/shared` từ bản **đã build** (`packages/shared/dist`, không có trong git).
Lệnh `build` của api/web đã tự build shared trước – chỉ cần chạy đúng các bước dưới.

## Yêu cầu
- Node ≥ 20, pnpm 10 (`corepack enable && corepack prepare pnpm@10.18.3 --activate`)
- MongoDB truy cập được từ VPS, HTTPS (Nginx/Caddy) trước web

## Lần đầu / mỗi lần cập nhật
```bash
git pull
pnpm install --frozen-lockfile      # cài ở THƯ MỤC GỐC repo, dùng pnpm (không dùng npm/yarn)
pnpm build                          # build shared → api → web (theo thứ tự phụ thuộc)
# hoặc từng phần: pnpm build:shared | pnpm build:api | pnpm build:web
```

## Biến môi trường
`apps/api/.env`
| Biến | Ý nghĩa |
|---|---|
| `MONGODB_URI` | Chuỗi kết nối MongoDB |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Chuỗi bí mật dài, ngẫu nhiên, khác nhau |
| `PORT` | Cổng API (VD 3001) |
| `WEB_ORIGIN` | Địa chỉ web, VD `https://app.ten-mien.vn` (CORS) |
| `COOKIE_DOMAIN` | Tên miền cookie, chỉ hostname (không kèm `https://` hay cổng) |
| `NODE_ENV` | `production` |
| `LANDING_ORIGINS` | Tên miền landing page được gửi brief (cách nhau dấu phẩy), chỉ cần khi landing KHÁC tên miền web |
| `LEADS_WORKSPACE_ID` | (Tuỳ chọn) workspace nhận brief; bỏ trống = workspace đầu tiên |
| `ZALO_BOT_TOKEN`, `ZALO_BOT_WEBHOOK_SECRET`, `ZALO_BOT_CHAT_URL`, `API_PUBLIC_URL`, `WEB_PUBLIC_URL` | Thông báo qua Zalo Bot – xem docs/zalo-bot.md (bỏ trống token = tắt Zalo) |
| `WEB_BASE_PATH` | Đường dẫn gốc của web, mặc định `/dashboard` – PHẢI khớp `NEXT_PUBLIC_BASE_PATH` (đường dẫn cookie đăng nhập) |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD`, `SEED_WORKSPACE_NAME` | Chỉ dùng khi chạy `pnpm --filter @qcc/api seed` lần đầu |

`apps/web/.env`
| Biến | Ý nghĩa |
|---|---|
| `NEXT_PUBLIC_API_URL` | Địa chỉ API (kèm `/api`) mà Next chuyển tiếp tới, VD `http://127.0.0.1:3001/api` – đặt TRƯỚC khi `pnpm build:web` |
| `NEXT_PUBLIC_BASE_PATH` | Đường dẫn gốc của web, mặc định `/dashboard` → web ở `ten-mien.vn/dashboard`. Đặt `""` để chạy ở gốc tên miền. Đổi thì build lại web và đổi `WEB_BASE_PATH` của API theo |

## Web chạy dưới /dashboard
- Mọi trang nằm dưới `/dashboard`: `/dashboard/login`, `/dashboard/my-tasks`, `/dashboard/overview` (Tổng quan, Admin)…
- Trình duyệt gọi API qua `/dashboard/api/*`, Next chuyển tiếp tới backend – không cần mở cổng API ra ngoài.
- Vào gốc web (`/`) của chính app Next sẽ tự chuyển tới `/dashboard`.
- Nginx (giữ nguyên đường dẫn, KHÔNG thêm `/` cuối proxy_pass):
```nginx
location /dashboard {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```
- Sau khi đổi đường dẫn gốc, người dùng cần đăng nhập lại 1 lần (cookie đăng nhập đổi đường dẫn).

## Chạy (VD pm2)
```bash
pm2 start "pnpm --filter @qcc/api start" --name qcc-api
pm2 start "pnpm --filter @qcc/web start" --name qcc-web
pm2 save
```

## Lỗi thường gặp
| Lỗi | Nguyên nhân | Cách sửa |
|---|---|---|
| `Cannot find module '@qcc/shared'` | Chưa build shared, hoặc cài bằng npm/yarn (không tạo liên kết workspace) | Chạy `pnpm install` ở gốc repo rồi `pnpm build` (hoặc `pnpm build:shared`) |
| Sửa enum/action trong `packages/shared` nhưng api/web không nhận | Chưa build lại shared | `pnpm build` lại toàn bộ |
| `ERR_PNPM_OUTDATED_LOCKFILE` | Lockfile cũ | `git pull` đủ cả `pnpm-lock.yaml` |
