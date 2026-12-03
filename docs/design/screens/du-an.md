# Màn hình Dự án

## Mục đích & ai dùng

Admin quản lý toàn bộ dự án. Leader thấy dự án mình phụ trách; các role khác thấy dự án có ít nhất một task chưa lưu trữ được giao cho mình. Trong trang chi tiết, Leader theo dõi toàn bộ task của dự án, role khác chỉ thấy task của mình. Danh sách không hiển thị số task trên từng thẻ.

## Bố cục

### Desktop

```text
┌──────────────────────────────────────────────────────────────┐
│ KHÔNG GIAN LÀM VIỆC                         [＋ Tạo dự án]   │
│ Dự án.  Quản lý dự án, đội ngũ và trạng thái triển khai.     │
├──────────────────┬──────────────────┬───────────────────────┤
│ Tổng dự án       │ Đang hoạt động   │ Đã lưu trữ            │
├─────────────────────────────────────┬────────────────────────┤
│ Đang hoạt động (n) | Đã lưu trữ (n) │ [Tìm tên / dịch vụ]    │
├──────────────────────┬───────────────────────────────────────┤
│ Dự án / dịch vụ      │ trạng thái · thành viên · Leader      │
│                      │ [Chỉnh sửa] [Thêm thành viên]         │
└──────────────────────┴───────────────────────────────────────┘
```

### Mobile

- Tiêu đề và nút tạo dự án ở cùng hàng; nút đảm bảo vùng chạm tối thiểu 44px.
- Ba số liệu tổng quan hiển thị thành các ô gọn.
- Tab trạng thái ở trên ô tìm kiếm; danh sách thẻ một cột.
- Form tạo/sửa mở dạng sheet từ cạnh dưới, danh sách thành viên một cột; nút lưu luôn dễ tiếp cận.

## Thành phần & dữ liệu

- Số dự án tổng, đang hoạt động, đã lưu trữ; lấy trực tiếp từ kết quả API hiện có.
- Tab “Đang hoạt động” và “Đã lưu trữ”; tab lưu trữ chỉ Admin thấy.
- Với Leader, danh sách gồm dự án đang hoạt động mà user là Leader hoặc có task được giao; role khác chỉ gồm dự án đang hoạt động có task được giao cho user hiện tại.
- Tìm kiếm phía client theo tên dự án và loại dịch vụ, không phát sinh API hoặc tải dữ liệu mới.
- Thẻ dự án: ký tự nhận diện, loại dịch vụ, trạng thái, số thành viên và số Leader.
- Form tạo/sửa dự án có mục “Người giám sát (Admin)”, cho chọn nhiều Admin active trong workspace; đây là phân công theo dõi, không đổi quyền Admin.
- Thao tác theo quyền hiện có: Admin sửa/lưu trữ/khôi phục; Admin hoặc Leader của dự án thêm thành viên.

## Thao tác chính

- **Tạo dự án** → mở form; yêu cầu tên và ít nhất một Leader.
- **Chỉnh sửa** → mở form với thông tin hiện có; Admin có thể cập nhật người giám sát.
- **Thêm thành viên** → mở danh sách nhân sự chưa thuộc dự án.
- **Lưu trữ / Khôi phục** → cập nhật trạng thái và tải lại danh sách.
- **Tìm kiếm** → lọc tức thời trong tab đang chọn; xóa từ khóa để xem lại danh sách.

## Trạng thái

- **Đang tải:** skeleton thẻ.
- **Trống:** giải thích chưa có dự án và đưa CTA tạo dự án cho Admin.
- **Không có kết quả tìm kiếm:** hướng dẫn đổi từ khóa và nút xóa tìm kiếm.
- **Lỗi:** hiện lỗi tải và nút thử lại.
- **Không có quyền thao tác:** ẩn các nút quản trị, vẫn cho xem danh sách theo quyền API.

## Microcopy

- CTA: “Tạo dự án”.
- Tìm kiếm: “Tìm theo tên hoặc dịch vụ”.
- Không có dự án: “Tạo dự án đầu tiên để bắt đầu phân công công việc.”
- Không tìm thấy: “Thử từ khóa khác hoặc xóa nội dung tìm kiếm.”
- Thành công: “Đã tạo dự án”, “Đã cập nhật dự án”, “Đã lưu trữ dự án”, “Đã khôi phục dự án”.

## Mở rộng sau MVP

Không thêm số liệu task giả vào tổng quan. Khi có API thống kê task và màn hình board/chi tiết dự án, có thể mở rộng thẻ hoặc thêm trang chi tiết mà không đổi schema dự án hay luồng API hiện tại.
