# Báo cáo nghiệm thu dự án

## Mục đích & ai dùng

Cho workspace Admin xem báo cáo đóng băng của các đợt đã nghiệm thu trong một dự án. Leader và nhân viên không được xem trang hoặc dữ liệu snapshot.

## Bố cục

```text
┌──────────────────────────────────────────────────────────────┐
│ ← Chi tiết dự án                                             │
│ BÁO CÁO DỰ ÁN · Tên dự án                                    │
├──────────────────────────────────────────────────────────────┤
│ ĐỢT 2 · ĐÃ NGHIỆM THU                                        │
│ Tháng 11 · ngày/người nghiệm thu                             │
│ [Tổng task] [Hoàn thành] [Tỷ lệ] [Trễ hạn]                   │
│ Task theo trạng thái       Kết quả theo người phụ trách      │
│ Ghi chú nghiệm thu                                             │
└──────────────────────────────────────────────────────────────┘
```

## Thành phần & dữ liệu

- Route `/projects/:projectId/reports`, mở từ nút “Xem báo cáo nghiệm thu” trên chi tiết dự án; nút chỉ hiện với Admin khi đợt đang chọn đã nghiệm thu.
- Hiển thị các đợt đã nghiệm thu, mới nhất trước.
- Mỗi báo cáo dùng `reportSnapshot` đã lưu lúc nghiệm thu: tổng task, task hoàn thành, tỷ lệ hoàn thành, task trễ hạn, breakdown theo trạng thái và người phụ trách.
- Hiển thị khoảng thời gian đợt, ngày/người nghiệm thu và ghi chú nghiệm thu.
- Không tính lại từ task hiện tại; task hoặc thành viên thay đổi sau này không làm thay đổi báo cáo.
- API chu kỳ chỉ trả snapshot và thông tin nghiệm thu cho Admin; UI ẩn trang với role khác.

## Trạng thái

- Đang tải: thông báo đang tải báo cáo.
- Trống: “Dự án chưa có đợt nào được nghiệm thu.”
- Dữ liệu cũ không có snapshot: hiển thị thông báo thay vì dựng báo cáo sai.
- Lỗi tải: nêu lỗi và có nút “Tải lại”.
- Không có quyền: “Chỉ Admin mới được xem báo cáo nghiệm thu”, không gọi API báo cáo.
