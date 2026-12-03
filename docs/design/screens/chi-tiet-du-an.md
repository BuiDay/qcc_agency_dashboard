# Màn hình Chi tiết dự án

## Mục đích & ai dùng

Admin xem mọi task. Leader xem toàn bộ task trong dự án mình phụ trách để theo dõi và quản lý tiến độ. Các role khác chỉ thấy task được giao cho mình. Nghiệm thu đợt vẫn kiểm tra toàn bộ task của dự án.

## Bố cục

### Desktop

```text
┌──────────────────────────────────────────────────────────────┐
│ ← Dự án / Tên dự án                     [＋ Tạo task]        │
│ Loại dịch vụ · Leader · Thành viên                           │
│ Đợt: Tháng 11 [Đang thực hiện]     01/11 → Nghiệm thu 30/11  │
├──────────────┬──────────────┬────────────┬───────────────────┤
│ Tổng task    │ Đang làm     │ Quá hạn    │ Hoàn thành (%)    │
├──────────────────────────────────────────────────────────────┤
│ [Bảng Kanban] [Lịch] · Task thường | Lịch lên bài            │
├──────────────────────────────────────────────────────────────┤
│ Tìm task  [Người phụ trách ▾]                                 │
├────────────┬────────────┬────────────┬────────────┬───────────┤
│ Brief (n)  │ Ý tưởng(n) │ Sản xuất(n)│ Duyệt (n)  │ ...       │
│ Task card  │ Task card  │ Task card  │ Task card  │           │
└────────────┴────────────┴────────────┴────────────┴───────────┘
```

### Mobile

- Thông tin dự án và số liệu được xếp dọc, không ép bảng rộng vào màn hình nhỏ.
- Đợt hiện tại và ngày nghiệm thu hiển thị rõ; lịch sử các đợt đã nghiệm thu mở từ bộ chọn đợt.
- Chuyển “Bảng / Lịch” bằng tab trong cùng trang; Calendar cuộn ngang theo ngày/tuần.
- Các cột Kanban cuộn ngang; từng thẻ có chọn “Chuyển sang” làm phương án thay cho kéo thả.
- Chi tiết task mở dạng drawer toàn màn hình; hành động phù hợp quyền nằm cuối drawer.

## Thành phần & dữ liệu

- Thông tin dự án, nhóm Leader/thành viên từ Project API và API đội ngũ dự án.
- Đợt dự án: tên/nhãn (ví dụ tháng), ngày bắt đầu, hạn nghiệm thu, trạng thái; Admin có thể mở trang báo cáo riêng khi project có đợt đã nghiệm thu.
- Lịch sử delay: lý do, người gửi, quyết định Admin, ghi chú duyệt, hạn cũ/mới và người cập nhật hạn.
- Tổng task, đang xử lý, quá hạn và phần trăm hoàn thành tính theo phạm vi hiển thị: toàn bộ task với Admin/Leader dự án, task được giao cho user hiện tại với role khác.
- 8 cột cố định theo shared `TaskStatusType`, nhãn cột không phụ thuộc dữ liệu cấu hình.
- Task có loại “Công việc” hoặc “Lịch lên bài”; lịch lên bài có ngày/giờ air, hạn công việc vẫn hiển thị riêng.
- Thẻ task: tiêu đề, người phụ trách, hạn hoặc ngày air, trạng thái tiếp nhận, số lần chỉnh sửa; task quá hạn có nhãn riêng.
- Tìm kiếm theo tên task ở phía client; Admin và Leader dự án có thêm lọc người phụ trách. Role khác không thấy task của người khác trong Kanban, Calendar hoặc drawer.
- Chi tiết task: loại, mô tả, người phụ trách/cộng tác viên, hạn/ngày air, đợt, cột, tiếp nhận, ghi chú nộp duyệt và số lần chỉnh sửa.
- Calendar có hai loại sự kiện: hạn công việc theo `dueDate`, lịch air theo `airAt`; một task publication có thể hiện cả hai mốc nếu có cả hạn sản xuất lẫn ngày đăng.

## Thao tác chính

- **Tạo task** (Admin/Leader) → chỉ khả dụng khi có đợt active; yêu cầu tiêu đề và người phụ trách thuộc đội ngũ dự án; task bắt đầu ở Brief, chờ tiếp nhận và tự gắn vào đợt đó.
- Tạo thành công → mở ngay chi tiết bằng dữ liệu trả về từ API; tải lại danh sách không được làm drawer rỗng.
- **Tạo đợt** (Admin/Leader) → nhập tên đợt, ngày bắt đầu và hạn nghiệm thu dự kiến; mỗi dự án chỉ có một đợt đang mở.
- **Đổi loại task** → công việc dùng hạn `dueDate`; lịch lên bài bắt buộc có `airAt`; mỗi ngày được nhập phải nằm trong khoảng ngày bắt đầu và hạn nghiệm thu của đợt đang mở.
- **Xin delay nghiệm thu** (Leader) khi đến hạn còn task chưa xong → nhập lý do; đợt tiếp tục active và Admin được thông báo.
- **Duyệt/từ chối delay** (Admin) → quyết định có ghi chú và thông báo lại Leader; từ chối giữ nguyên hạn, Leader có thể gửi yêu cầu mới.
- **Chọn hạn nghiệm thu mới** → chỉ Leader thực hiện sau khi Admin duyệt; lưu hạn cũ/mới và lịch sử người cập nhật.
- **Nghiệm thu đợt** (Admin/Leader) → lưu snapshot báo cáo task, người nghiệm thu và thời gian; đợt chuyển sang đã nghiệm thu. Khách tiếp tục thì tạo đợt mới.
- Khi đợt đang chọn đã nghiệm thu, Admin thấy nút “Xem báo cáo nghiệm thu” → mở trang riêng liệt kê báo cáo snapshot các đợt đã đóng; báo cáo chỉ hiển thị cho workspace Admin.
- **Sửa task / giao lại** (Admin/Leader) → cập nhật tiêu đề, mô tả, người phụ trách, cộng tác viên và hạn.
- **Chuyển cột** → kéo thả trên desktop hoặc chọn cột; backend kiểm tra quyền và workflow, UI tải lại dữ liệu nếu bị từ chối.
- **Tiếp nhận / Báo bận** → người được giao; báo bận bắt buộc có lý do.
- Người được giao có nút “Tiếp nhận” ngay trên thẻ task và trong drawer; Admin có thể tiếp nhận thay theo quyền hiện có.
- Nếu task đang giao cho người khác, Leader không nhận thay; drawer nêu rõ người phụ trách và hướng dẫn đổi người giao nếu có quyền.
- **Nộp duyệt** → người được giao sau khi tiếp nhận task.
- **Duyệt / Trả về chỉnh sửa** → Admin/Leader tại bước duyệt nội bộ hoặc khách duyệt thủ công.
- **Lưu trữ task** → Admin/Leader; task không bị xóa cứng.
- **Mở task** → drawer giữ ngữ cảnh board và cho phép xem các trường hiện có.

## Trạng thái

- **Đang tải:** skeleton cho tổng quan và các cột.
- **Trống:** hướng dẫn tạo task; CTA chỉ hiện cho Admin/Leader.
- **Lỗi tải:** thông báo tiếng Việt và nút thử lại.
- **Chi tiết task chưa tải xong / tải lỗi:** drawer vẫn có trạng thái chờ hoặc lỗi cùng nút “Tải lại”, không để nội dung trắng.
- **Không có quyền:** thông báo lỗi từ API; không hiển thị nút thao tác sai vai trò.
- **Thao tác thất bại:** khôi phục vị trí/thông tin cũ, hiện thông báo; backend là nguồn quyết định quyền cuối cùng.

## Microcopy

- CTA: “Tạo task”, “Chỉnh sửa task”, “Chuyển sang…”.
- Task: “Tiếp nhận”, “Báo bận”, “Nộp duyệt”, “Duyệt nội bộ”, “Trả về chỉnh sửa”, “Ghi nhận khách duyệt”, “Lưu trữ”.
- Lỗi quyền chuyển cột: “Bạn chưa thể chuyển task tới cột này.”
- Trống: “Chưa có task trong dự án. Tạo task đầu tiên để bắt đầu.”
- Đợt: “Tạo đợt mới”, “Nghiệm thu đợt”, “Đã nghiệm thu”.
- Task type: “Công việc”, “Lịch lên bài”, “Ngày air”.

## Giới hạn theo API hiện có

Checklist, bình luận, lịch sử hoạt động và file đính kèm chưa có API tương ứng trong backend hiện tại nên chưa xuất hiện thành thao tác trên màn hình. Có thể bổ sung sau mà không đổi luồng Kanban/task đang dùng.

Không thể nghiệm thu đợt nếu còn task chưa hoàn thành; khi đến hạn, Leader phải qua luồng xin delay. Nếu chưa có đợt active, màn hình ưu tiên tạo đợt và khóa thao tác tạo/sửa task. Khi tạo đợt đầu hoặc đợt kế tiếp, task active chưa có `cycleId` được gắn vào đợt mới; task của đợt đã nghiệm thu giữ nguyên lịch sử và chỉ đọc.
