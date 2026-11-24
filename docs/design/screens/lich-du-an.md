# Calendar dự án

## Mục đích & ai dùng

Cho Admin, Leader và Nhân viên xem hạn xử lý công việc cùng lịch air của nội dung trong một dự án. Calendar là một chế độ xem của trang chi tiết dự án; dữ liệu event vẫn là task để giữ chung phân công, quyền, workflow và báo cáo.

## Bố cục

### Desktop

```text
┌──────────────────────────────────────────────────────────────┐
│ LỊCH THEO ĐỢT                                                 │
│ Đợt tháng 11 · 01/11/2026 – 30/11/2026        [‹] [Hôm nay] [›]│
│ [Bảng Kanban] [Lịch]                                         │
├──────────────────────────────────────────────────────────────┤
│ [Người phụ trách ▾] [Loại lịch ▾]                             │
│ Tháng 11 · 2026                                  30 ngày      │
│ T2      T3      T4      T5      T6      T7      CN           │
│ 1       2       3       4       5       6       7            │
│         [Air · Sản xuất] Bài A [Chỉnh sửa] Bài B             │
│ ● Hạn công việc  ● Lịch air   [chú thích màu trạng thái task] │
└──────────────────────────────────────────────────────────────┘
```

### Mobile

- Chỉ hiển thị một tháng mỗi lần; nút ‹/› chuyển tháng trước/sau trong phạm vi đợt.
- Nút “Hôm nay” mở tháng hiện tại nếu ngày hiện tại nằm trong đợt; tháng đầu đợt được mở khi tháng hiện tại ở ngoài phạm vi.
- Tiêu đề “Tháng X · YYYY” và số ngày thuộc đợt giúp nhận biết tháng đầu/cuối chỉ hiển thị một phần.
- Calendar cuộn ngang để giữ vùng chạm đủ rộng; chạm event để mở task.

## Thành phần & dữ liệu

- Bộ chọn đợt; mặc định đợt đang hoạt động, có thể xem lịch sử.
- Calendar chỉ render tháng đang xem; nút ‹/› bị khóa tại tháng đầu/cuối đợt. Những ngày ngoài khoảng bắt đầu–nghiệm thu bị làm mờ và không có event.
- Tiêu đề hiển thị tên đợt và khoảng ngày; từng tháng có tiêu đề riêng để không nhầm tháng/năm khi đợt kéo dài qua nhiều tháng.
- Nếu đợt chờ Admin duyệt delay, hiển thị nhãn “Chờ duyệt gia hạn”; nếu đã duyệt, Leader mới được chọn hạn nghiệm thu mới.
- “Công việc” lấy ngày từ `dueDate`; “Lịch lên bài” lấy thời điểm đăng từ `airAt`.
- Lọc loại event (hạn công việc/lịch air), người phụ trách và tìm kiếm task; điều hướng tháng trước/sau trong phạm vi đợt.
- Event Air có nhãn “Air”; event hạn không lặp chữ “Hạn” trong ô ngày. Mỗi event hiển thị tên task, người phụ trách, trạng thái và màu nhất quán với Kanban; chú thích loại lịch và màu hiển thị bên dưới lịch.
- Nếu task publication có cả `dueDate` và `airAt`, hiển thị hai event cùng liên kết về một task, có nhãn phân biệt.

## Thao tác chính

- Chạm event → mở drawer task trong ngữ cảnh dự án.
- Admin/Leader sửa hạn hoặc thời điểm air qua form task; Nhân viên chỉ xem hoặc thao tác task được giao theo quyền.
- Đợt đã nghiệm thu là chỉ đọc; calendar toàn workspace có thể tổng hợp các dự án sau này.

## Trạng thái & microcopy

- Đang tải: skeleton calendar.
- Trống: “Đợt này chưa có hạn công việc hoặc lịch air.”
- Lỗi tải task: hiển thị lỗi riêng và cho phép tải lại mà không làm mất trang dự án.
- Không có kết quả bộ lọc: “Không có lịch phù hợp với bộ lọc.”
- Nhãn: “Hạn công việc”, “Lịch air”, “Đã nghiệm thu”.

## Mở rộng sau MVP

Calendar project dùng `dueDate`, `airAt`, `cycleId` và `projectId`; có thể tổng hợp thành lịch workspace, lọc theo khách hàng/nhân sự và đồng bộ lịch ngoài mà không tạo bản ghi event trùng lặp.
