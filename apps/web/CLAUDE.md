# Frontend (apps/web) – Next.js App Router + TypeScript

Bối cảnh chung xem CLAUDE.md ở gốc repo. File này là quy tắc riêng cho frontend.

## Stack
- Tailwind + shadcn/ui; TanStack Query cho dữ liệu server; react-hook-form + zod cho form;
  dnd-kit cho kéo thả (hỗ trợ cảm ứng); date-fns locale vi.
- Gọi API NestJS qua 1 api client chung; type sinh từ Swagger bằng openapi-typescript;
  enum/type dùng chung import từ packages/shared.
- Auth bằng httpOnly cookie từ backend; middleware Next chặn route theo đăng nhập và vai trò.

## Cấu trúc (áp dụng cho mọi trang)
- Mỗi trang lớn: `features/<domain>/components/<trang>/` gồm 1 hook dữ liệu `use-<trang>.ts` (gọi API, quyền,
  thao tác, toast) + file trang ghép các component nhỏ (mỗi file < ~250 dòng, 1 nhiệm vụ). Route trong `app/` chỉ import trang.
- Dùng chung: `src/lib/errors.ts` (getErrorMessage), `src/lib/dates.ts`, `src/lib/labels.ts`,
  `features/tasks/components/task-status.tsx` (StatusBadge/StatusDot/TaskChip, màu trạng thái).
- UI: component shadcn trong `src/components/ui` (thêm bằng `pnpm dlx shadcn@latest add <tên>`, cần Node ≥ 20);
  token màu trong `src/app/globals.css` (bg-status-*, text-danger…). Thông báo dùng `toast` (sonner), không tự làm toast.
- Phong cách QCC (đã chốt, người dùng thích hơn kiểu tối giản): font Be Vietnam Pro, tiêu đề `page-title` rất đậm có chấm xanh,
  nhãn `eyebrow` in hoa xanh, xanh lá chanh `bg-highlight` cho logo/ô dự án/biểu tượng, nút chính xanh tím có bóng, nền #f7f8fc,
  thẻ trắng `rounded-2xl border shadow-card`, tab lọc dạng gạch chân `<TabsList variant="line">`.
- Màu (đã chốt, giao diện nhiều màu): gradient CHỈ dùng ở sidebar, trong nội dung trang dùng màu đặc; sidebar gradient xanh tím + mục chọn xanh lá chanh; số liệu dùng `StatTile`
  (`src/components/app/stat-tile.tsx`, tone theo ý nghĩa: red quá hạn, amber hôm nay, indigo chờ nhận, violet chờ khách…);
  màu trạng thái lấy từ `STATUS_STYLES` (dot/column/bar/edge); màu dự án `projectColor(name)`.
- MỖI VAI TRÒ 1 MÀU, dùng thống nhất ở mọi nơi (`src/components/app/role.tsx` – `ROLE_STYLES`, `RoleBadge`, `RoleLegend`):
  Admin xanh tím · Leader vàng · Designer hồng · Editor xanh dương · Content Writer xanh lá · Khách hàng xám.
  Avatar luôn truyền `role` khi biết vai trò (`<UserAvatar name role>`, `<AvatarStack people={[{name, role}]}>`).
  Không tự đặt màu lẻ ngoài các bảng này.
- Khung trang: `<PageBody>` + `<PageHeader eyebrow title description back actions>` (`src/components/app/page-header.tsx`);
  avatar dùng `UserAvatar`/`AvatarStack`, trạng thái trống dùng `EmptyState` (`src/components/app/`).
- Mở thẳng 1 task: `/projects/<id>?task=<taskId>` (dùng ở Việc của tôi, Thông báo, Tổng quan).
- Khung chi tiết task bên phải dùng chung: `features/projects/components/detail/task-panel.tsx` (`useTaskPanel` + `TaskPanel`) – trang dự án và Lịch tổng (`CalendarTaskPanel`) đều dùng, không viết lại.
- Lưới lịch tháng + sự kiện task dùng chung `features/tasks/lib/calendar-grid.ts` (lịch dự án và `/calendar`).
- Nội dung định dạng (mô tả task, bình luận): soạn bằng `RichTextEditor`, hiển thị bằng `RichTextView` (`src/components/app/rich-text/`); tải ảnh/tệp qua `uploadFile` + link `fileUrl(id)` (`features/files/api/files-api.ts`), không tự gọi S3.
- Nội dung trang Quy định: `features/rules/rules-content.ts` – đổi quyền/quy trình/KPI thì cập nhật luôn file này.
- Web chạy dưới basePath (`NEXT_PUBLIC_BASE_PATH`, mặc định `/dashboard`): gọi API bằng `apiPath('/...')` (`src/lib/api-path.ts`), KHÔNG viết cứng `'/api'`; link nội bộ dùng `<Link>`/router (tự thêm basePath). Trang Tổng quan Admin: `/overview`.
- Không viết CSS riêng: chỉ Tailwind + token trong globals.css.

## Cấu trúc gốc
- app/(auth)/login, app/(app)/... cho khu nội bộ; chừa sẵn app/(portal)/... cho khách (chưa làm).
- src/features/<domain>/ (tasks, board, projects, clients, members...) chứa components, hooks, api.
- src/lib/permissions.ts: can() phía client chỉ để ẩn/hiện nút (backend mới là nơi chặn thật).
- src/lib/errors.ts: map ERROR_CODE từ backend → câu tiếng Việt dễ hiểu.

## UX bắt buộc
- Bám đặc tả trong docs/design/. Nếu màn hình chưa có đặc tả: đề xuất bố cục hợp lý và ghi chú để duyệt lại.
- Kéo thả optimistic update; backend từ chối (VD: TASK_COLUMN_LOCKED) → thẻ quay về chỗ cũ + toast tiếng Việt.
- Mobile: Kanban 1 cột/lần, vuốt ngang; chi tiết task mở toàn màn hình; có menu "Chuyển sang..." thay kéo thả.
- Nút hành động hiện theo vai trò và trạng thái task (Tiếp nhận / Báo bận / Nộp duyệt / Duyệt / Trả về).
- Mọi màn hình có trạng thái loading (skeleton), trống, lỗi.
- Tạm dùng refetch định kỳ 15–30s cho Kanban thay realtime.

## Cách làm việc
- Mỗi bước: mục đích → file cần tạo/sửa → code → cách chạy thử.
- API cần mà chưa có: ghi vào docs/api-contract.md mục "CẦN BACKEND" (endpoint + request/response mong muốn);
  trong lúc chờ dùng mock (MSW) cùng shape.
