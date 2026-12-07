# Tiến độ

## Đã xong
- Xác định phạm vi MVP 1a / 1b và các giai đoạn mở rộng theo hướng agency marketing.
- Chốt công nghệ monorepo pnpm, NestJS + MongoDB, Next.js, shared package để centralize enum/type.
- Hoàn thiện khung repo + hướng dẫn phụ trách theo từng phần: [CLAUDE.md](../CLAUDE.md), [apps/api/CLAUDE.md](../apps/api/CLAUDE.md), [apps/web/CLAUDE.md](../apps/web/CLAUDE.md), [docs/design/CLAUDE.md](../docs/design/CLAUDE.md).
- Thiết kế dữ liệu, ma trận quyền, vòng đời task, và luồng nghiệp vụ chính trong [docs/flow.html](./flow.html) và kiến thức nền trong [docs/DECISIONS.md](./DECISIONS.md).
- Backend nền đã có: NestJS app, MongoDB connection, auth JWT, users/workspaces/members, policy guard, Swagger, seed admin, test PolicyService, và shared enum/roles/actions.
- Shared package đã có các type/enum dùng chung: role, action, task status, error code.
- Backend task API đã có CRUD/lưu trữ, lọc task theo project/assignee/status/date, workflow acceptance/review/client-review, move dùng fractional indexing và activity log cho mọi thay đổi thành công.
- Đã có unit test cho policy và các nhánh chuyển trạng thái task; API contract và quyết định phân quyền theo project được ghi nhận.
- Backend Projects API đã có tạo/list/detail/update/archive và thêm thành viên dự án; gán Leader/Member bằng userId thuộc workspace.
- Backend có `POST /users` chỉ dành cho Admin, tạo user và membership cùng workspace; luồng `/members` dùng chung logic tạo tài khoản.
- Auth API hỗ trợ access JWT qua cookie hoặc Bearer; login/refresh trả access token để client gửi `Authorization` khi không gửi cookie credentials.
- Backend Projects/Tasks API đã có CRUD project/task, thành viên dự án, workflow task, fractional position và activity log; thay đổi đã push trên branch `feat/task-api` (commit `58635b3`).
- Đã sửa Mongoose schema để lệnh seed nạp model; build thành công và 13 unit test đạt. Seed vẫn chưa tạo admin do lỗi TLS handshake tới MongoDB Atlas.
- Task được kiểm tra project tồn tại, cùng workspace, chưa archive; người được giao/cộng tác viên phải nằm trong project. Quyền Leader được giới hạn theo project thay cho quyền quản lý task workspace-wide.
- UI/UX đã có [design system](./design/design-system.md) và [sitemap](./design/sitemap.md) cho desktop/mobile; cặp màu chủ đạo đã chốt là xanh lá `#d2fd4b` + xanh dương `#4f48e3`.
- Đã đặc tả màn hình [Đăng nhập](./design/screens/dang-nhap.md) và [Việc của tôi](./design/screens/viec-cua-toi.md), gồm wireframe desktop/mobile, quyền, trạng thái và microcopy.
- Đã đặc tả trang [Nhân sự](./design/screens/nhan-su.md): mọi Admin đều thấy tab trong điều hướng; Leader/Nhân viên không thấy, quyền truy cập vẫn do backend kiểm tra.
- Đã triển khai frontend `/team`: danh sách nhân sự từ API, tìm kiếm/lọc, tạo user, đổi role, tạm ngưng/kích hoạt; tab chỉ hiện với Admin trên desktop/mobile. Backend dùng `GET/POST /members` và `PATCH /members/:id` hiện có; đã giới hạn đọc danh sách cho Admin, chặn Staff/Leader và ngăn Admin tự hạ quyền/tạm ngưng tài khoản của mình.
- Sidebar và điều hướng mobile dùng component `AppNavigation` trong layout chung nhóm `(app)`; chuyển tab bằng Next.js Link nên shell không bị tải/mount lại. CSS responsive trang Nhân sự hoạt động bình thường trên desktop/mobile.
- Frontend Next.js đã khởi tạo; `/login` gọi API auth thật; refresh cookie khôi phục phiên, access token chỉ giữ trong memory và nhóm route `(app)` được bảo vệ sau khi xác thực.
- Frontend dùng same-origin `/api` rewrite; backend nhận alias cookie cũ `refresh_token`, chuẩn hóa sang `qcc_refresh`, và xóa cookie cũ/không hợp lệ khi refresh bị từ chối. Đã xác định `COOKIE_DOMAIN` local chứa scheme/port gây lỗi Express khi xóa cookie; backend giờ chuẩn hóa hostname và bỏ Domain cho localhost/IP. Người dùng cần đăng nhập lại sau khi API cập nhật để cookie refresh được cấp theo secret hiện tại.
- Auth refresh và JWT strategy tra cứu member theo `_id` rồi xác thực riêng user/workspace/active. JWT strategy ưu tiên Bearer token mới khi request có cả Bearer và cookie access cũ; cookie vẫn là fallback. Khi request refresh không có cookie, backend không gửi lệnh xóa cookie để tránh race với login. Đã thêm unit test cho các luồng.
- Trang “Việc của tôi” đã dựng theo đặc tả bằng mock data: nhóm theo hạn, lọc trạng thái/dự án, chi tiết task, tiếp nhận và báo bận.
- Trang Dự án đã được làm mới responsive: tổng quan số dự án, tìm theo tên/dịch vụ, thẻ trạng thái rõ ràng, empty state và nút thao tác nhất quán; không giả lập số lượng task khi chưa có API tổng hợp.
- Đã bổ sung đặc tả UI trang Dự án tại [docs/design/screens/du-an.md](./design/screens/du-an.md); UI giữ nguyên API và dữ liệu hiện có để sau này mở rộng sang trang chi tiết/board.
- Đã triển khai `/projects/:projectId`: Kanban theo 8 `statusType`, tiến độ/việc quá hạn/chờ tiếp nhận, lọc task, hiển thị người phụ trách, tạo/sửa/giao lại task, kéo thả/chuyển cột, tiếp nhận/báo bận/nộp duyệt/duyệt/ghi nhận khách duyệt và lưu trữ theo quyền.
- Bổ sung `GET /projects/:id/team` có kiểm tra quyền đọc project để trả tên đội ngũ theo userId; cập nhật API contract và đặc tả [chi tiết dự án](./design/screens/chi-tiet-du-an.md). Checklist, bình luận và tệp đính kèm chưa có API nên chưa đưa vào giao diện theo phạm vi đã chọn.
- Xác minh API: 34/34 unit test và build thành công; frontend lint/build thành công.
- Đã chốt nghiệp vụ task `normal/publication`, chu kỳ dự án, ngày nghiệm thu dự kiến/thực tế, snapshot báo cáo khi đóng đợt; cập nhật mô hình dữ liệu ở [CLAUDE.md](../CLAUDE.md), quyết định và sitemap.
- Đã đặc tả Calendar dự án ở [lich-du-an.md](./design/screens/lich-du-an.md): `dueDate` cho hạn công việc, `airAt` cho lịch air; cùng một task có thể có cả hai event.
- Đã chốt luồng delay nghiệm thu: task chưa xong thì Leader gửi lý do, Admin nhận thông báo và duyệt/từ chối; chỉ sau khi duyệt Leader mới nhập hạn mới. Từ chối giữ nguyên deadline, đợt vẫn mở.
- Đã triển khai shared enum, schema/API chu kỳ, xin/duyệt/từ chối delay, đặt hạn mới sau duyệt, snapshot nghiệm thu và khóa task ở đợt đã nghiệm thu.
- Khi tạo đợt, backend tự giao task báo cáo tiến độ cho Leader mỗi thứ Hai trong khoảng đợt và task tổng kết hạn ngày nghiệm thu; gia hạn sẽ bổ sung các thứ Hai mới, dời hạn task tổng kết và ghi activity. Đọc danh sách đợt active sẽ tự bù task báo cáo còn thiếu; frontend tải đúng task thuộc đợt vừa tạo. Backend build và frontend lint thành công.
- API exception filter giữ lại mã lỗi cụ thể bên trong response NestJS thay vì đổi mọi lỗi 409 thành `CONFLICT`, giúp debug đúng nguyên nhân.
- Sửa API build target Node16 để giữ native `import()` của `fractional-indexing` ESM; xác nhận file `dist` dùng `import()` và Node 18 nạp package thành công.
- Dự án có mục Người giám sát cho chọn nhiều Admin active; backend lưu và xác thực đúng workspace, frontend hỗ trợ tạo/sửa; quyền Admin không đổi.
- Đã siết quy tắc: task mới chỉ được tạo khi có đợt active; task legacy chưa gắn chu kỳ được gắn vào đợt mới khi mở đợt.
- Ngày hoàn thành và lịch air được kiểm tra ở API để nằm trong ngày bắt đầu–ngày nghiệm thu của đợt; frontend giới hạn ngày chọn theo đợt.
- Đã triển khai `taskType=normal|publication`, `airAt`, tự gắn task mới vào đợt active và gắn task legacy chưa thuộc đợt khi mở đợt.
- Trang chi tiết dự án có bộ chọn/lịch sử đợt, thao tác delay/nghiệm thu, Calendar tháng với event hạn và air, và chọn loại task khi tạo/sửa; báo cáo nghiệm thu mở từ trang Admin riêng.
- Xác minh: shared/API build đạt, backend 45 unit test đạt, frontend lint và production build đạt.
- Trang chi tiết dự án tách lỗi tải task khỏi lỗi tải project, có thông báo và nút tải lại; empty state nêu rõ task thuộc đợt nào.
- Sau khi tạo task, drawer mở ngay với task trả về từ API và giữ thông tin đó nếu lần tải lại danh sách lỗi/thiếu; trạng thái chi tiết chờ hoặc lỗi có nút tải lại thay vì để panel trắng.
- Khi đổi trạng thái, giao diện cập nhật bằng task API trả về thay vì tải lại cả danh sách; tạo task gửi thông báo in-app cho người được giao (không tự thông báo người tạo).
- Bổ sung tương thích dữ liệu task cũ: cờ `archived` bị thiếu không làm task biến mất; khi project đã có đợt active, task chưa có `cycleId` được tự gắn vào đợt và ghi activity khi đọc danh sách đợt.
- Task mới lưu rõ `workspaceId`, `cycleId`, `archived=false`; API chọn đợt active mới nhất nhất quán với thứ tự hiển thị để tránh task nằm trong đợt khác sau khi reload.
- Khôi phục nút “Tạo task” trên đầu trang chi tiết; nút hiện cho Admin/Leader được gán vào project khi đợt đang active, kể cả khi đã quá hạn nghiệm thu nhưng chưa đóng đợt.
- Chi tiết task giải thích rõ khi Leader không thể tiếp nhận vì task đang giao cho người khác; xác nhận Leader được tiếp nhận task của chính mình nhưng không nhận thay.
- Thêm nút “Tiếp nhận” ngay trên thẻ cho người được giao; sau thao tác giữ task từ response API thay vì phụ thuộc tải lại danh sách.
- Sửa lỗi 404 khi người phụ trách tiếp nhận task: chuẩn hóa `workspaceId` sang ObjectId trong truy vấn task và dùng workspaceId từ task đã xác thực khi cập nhật; kiểm tra GET chi tiết trả 200 và task chuyển sang “Đã tiếp nhận”.
- Trang chi tiết dự án lọc theo role: Admin thấy toàn bộ task; Leader thấy task toàn team trong project mình quản lý; role khác chỉ thấy task được giao cho mình. Nghiệm thu đợt vẫn dùng toàn bộ task.
- Trang danh sách dự án: Admin thấy tất cả (kể cả lưu trữ); Leader thấy project mình quản lý hoặc có task được giao; role khác chỉ thấy project có task chưa lưu trữ được giao cho mình.
- Đã ẩn topbar breadcrumb ở tất cả trang nội bộ; giữ sidebar và thanh điều hướng mobile để chuyển trang.
- Container nội dung trang nội bộ và Nhân sự dùng toàn bộ chiều rộng vùng chính; padding vẫn thay đổi theo breakpoint để phù hợp desktop/mobile.
- Trang Nhân sự cho Admin chỉnh sửa tên/email/mật khẩu tài khoản dùng chung toàn hệ thống và role workspace hiện tại; email được chuẩn hóa/kiểm tra trùng, mật khẩu mới được hash và yêu cầu tối thiểu 12 ký tự. Admin vẫn không thể tự hạ role hoặc tạm ngưng chính mình. Auth hiện chưa có cơ chế thu hồi phiên cũ khi đặt lại mật khẩu.
- Báo cáo snapshot của đợt đã nghiệm thu chuyển sang trang `/projects/:projectId/reports`, chỉ Admin xem; trang tổng hợp các đợt đã đóng và hiển thị tổng task, hoàn thành, tỷ lệ, trễ hạn, phân bố trạng thái/người phụ trách, thời gian/người nghiệm thu và ghi chú.
- Calendar dự án chỉ hiển thị một tháng mỗi lần, có nút ‹/› chuyển tháng trong phạm vi đợt và nút “Hôm nay”; từng event hiện tên task, người phụ trách, trạng thái và màu tương ứng. Event Air có nhãn “Air”, event hạn không lặp chữ “Hạn”; giữ bộ lọc và thao tác mở drawer, mobile cuộn ngang theo tháng.
- Test xác nhận API lọc task theo `cycleId`; frontend lint và production build đạt sau khi hoàn thiện Calendar.
- Đã hoàn thiện nền frontend nội bộ gồm đăng nhập/khôi phục phiên qua API, trang Nhân sự dùng API và “Việc của tôi” dùng mock data; app shell/sidebar dùng chung qua layout để giữ trạng thái khi chuyển trang.
- Auth cookie/JWT đã xử lý tương thích cookie refresh cũ, chuẩn hóa cookie theo môi trường local và xác thực member/workspace/active; đã thêm test cho controller, service và JWT strategy.
- Commit `ca7b823` đã push lên `feat/task-api`; xác minh backend 30/30 test, build API, lint frontend và production build frontend đều đạt.
- Dời deadline + KPI (2026-11-25): người thực hiện **xin** dời kèm lý do (nút "Xin dời deadline", đỏ "Trễ deadline – xin dời hạn" khi quá hạn; "Nhận & xin dời deadline" khi được giao) → Leader/Admin duyệt (không tính trễ) hoặc từ chối (giữ hạn cũ) ngay trong task; thẻ Kanban có nhãn "Xin dời hạn". Báo bận → Leader + người giao việc, Leader "Dời deadline & giao lại". Lịch sử deadline hiện trạng thái duyệt. Task đã quá hạn ở dự án có giám sát: Leader duyệt → người giám sát xác nhận mới đổi hạn/không tính trễ (task báo bận không tính trễ trong KPI). Người giám sát dự án nhận mọi thông báo deadline (báo bận, xin dời, kết quả duyệt, Leader tự dời). Trang Workload có tab "KPI đúng hạn" theo tháng (tỷ lệ đúng hạn, trễ, đang trễ, dời được duyệt, bị từ chối, báo bận, danh sách task bị tính trễ). API 75/75 test, web tsc/lint đạt.

- Trang Tổng quan cho Admin (`/dashboard`, mặc định sau đăng nhập) và Lịch tổng mọi dự án (`/calendar`, mọi nhân sự) – 2026-11-25. API 85 test đạt; web tsc/lint đạt; kiểm tra giao diện bằng dữ liệu giả lập desktop + mobile.
- KPI đợt + loại nội dung (2026-11-25): lịch lên bài chọn Post/Video; nút "Xác nhận đã air" (kèm link) trong task; đợt đặt KPI (số post/video) khi tạo, sửa được khi đang chạy, thanh tiến độ "đã air / mục tiêu" + cảnh báo thiếu bài chưa lên lịch; nghiệm thu chốt KPI (cảnh báo nếu chưa đạt), người giám sát "Chốt KPI"; KPI hiện ở báo cáo nghiệm thu và trang Tổng quan. Lịch tổng chuyển sang chỉ Admin, thêm chú thích màu, bỏ gạch ngang task đã xong.
- Trang Quy định `/rules` (2026-11-25): 6 điều cần nhớ, quy định theo nhóm (vai trò, đợt, quy trình task, tiếp nhận/báo bận, deadline, KPI cá nhân, lịch lên bài & KPI đợt, người giám sát, tài liệu/bình luận, thông báo, dữ liệu) + thuật ngữ; lọc theo vai trò, tìm kiếm, mục lục; desktop + mobile.
- Lịch tổng: bấm task mở khung chi tiết bên phải ngay trên lịch (xem, thao tác, sửa, tạo task tiếp theo) giống bảng Kanban; khung task tách thành component dùng chung `task-panel.tsx` (2026-11-26).
- Các vòng duyệt & góp ý (2026-11-26): lưu ghi chú từng lần nộp, bắt buộc góp ý khi trả về, chi tiết task hiện timeline theo vòng. Việc của tôi làm nổi bật nhóm Hôm nay/Quá hạn. API 93 test đạt.
- "Cần bạn xử lý" ở Việc của tôi (2026-11-26): người giám sát thấy việc chờ xác nhận dời hạn, chốt KPI, xin gia hạn đợt, báo bận; Leader thấy bài chờ duyệt (kể cả không chọn người duyệt), xin dời, báo bận; người duyệt thấy bài của mình. Badge menu cộng thêm số việc chờ. Link `?cycle=` mở đúng đợt. API 96 test đạt.
- Form task: người phụ trách/duyệt/phối hợp chọn từ mọi người trong dự án (Leader, thành viên, người giám sát), nhóm theo vai trò. Trang dự án có "Tài liệu dự án" (link Drive/Docs…, xem nhanh, Leader/Admin quản lý). API 98 test đạt (2026-11-26).
- Chặn tự xoá trễ hạn (2026-11-29): task của chính mình ai cũng phải xin dời, không tự duyệt, không tự sửa deadline; tự chuyển cho Leader/giám sát/Admin khác. API 103 test đạt.
- Web chạy dưới `/dashboard` (2026-12-03): basePath cấu hình qua env, gọi API qua `apiPath`, cookie refresh theo `WEB_BASE_PATH`, Tổng quan ở `/dashboard/overview`, hướng dẫn Nginx trong docs/deploy.md.
- Khách hàng tiềm năng (2026-12-06): API công khai nhận brief landing page, trang Admin `/leads` (lọc trạng thái, tìm kiếm, chi tiết brief, gọi/Zalo/email nhanh, người phụ trách, ghi chú), thông báo Admin khi có brief mới. Hướng dẫn tích hợp docs/landing-brief-api.md. API 107 test đạt.
- Trang Tổng quan có khung "Khách hàng tiềm năng": số brief mới chưa liên hệ, brief trong tháng, 5 brief gần nhất (2026-12-06).
- Thông báo qua Zalo Bot (2026-12-07): kết nối tài khoản/nhóm dự án bằng mã 6 số, gửi việc cần làm qua Zalo cá nhân, tin việc mới/đã air/khách duyệt/nghiệm thu vào nhóm, Admin kiểm tra bot + đăng ký webhook. Chưa đối chiếu được tài liệu Zalo – cần chạy thử với bot thật (docs/zalo-bot.md). API 112 test đạt.
- Nhắc việc tự động (2026-12-07): bản tin sáng 8h qua Zalo, nhắc sắp đến hạn 16h, leo thang quá hạn 1/3 ngày, nhắc chưa tiếp nhận 4h/24h; chống gửi lặp bằng `reminderLogs`. API 116 test đạt. Cần chạy thử với bot thật qua 1 ngày làm việc.
- Tin Zalo task mới dạng thẻ chi tiết; theo dõi gửi/lỗi/chưa kết nối/đã mở (mục "Tin Zalo" trong chi tiết task), Admin xem ai chưa kết nối Zalo (2026-12-07). API 118 test đạt.
## Đang làm
- ✅ Người duyệt task (`reviewerId`, mặc định Leader) + thông báo "Có bài cần duyệt" khi task vào Duyệt nội bộ; nhóm "Chờ bạn duyệt" ở Việc của tôi. Bình luận task (collection `comments`, thông báo người liên quan, xoá = ẩn). Còn thiếu: @nhắc tên, bình luận cho khách (portal).
- ✅ Đính kèm link cho task (Google Drive/Docs/Sheets/Slides/Forms, Figma, Canva…): collection `attachments`, API `GET/POST/DELETE /tasks/:id/attachments`, dán nhiều link một lần, link khi tạo task, số 📎 trên thẻ. Upload file thật (R2) để sau.
- ✅ Giao diện đã chốt: nhận diện QCC (Be Vietnam Pro, tiêu đề đậm có chấm) + nhiều màu (sidebar gradient, ô số liệu màu theo ý nghĩa, cột Kanban theo trạng thái, màu riêng từng dự án). Commit đến `d34955a`, chưa push.
- ✅ Thiết kế lại toàn bộ UI (Tailwind + shadcn/ui, phong cách Linear): khung app nội dung nổi trên nền, thanh tiêu đề/breadcrumb, avatar màu; Việc của tôi (lời chào, số liệu, nhóm theo hạn, thao tác nhanh), Dự án, Chi tiết dự án, Nhân sự, Workload (thanh tải), Thông báo (mở thẳng task), Báo cáo nghiệm thu, Đăng nhập. Mọi trang tách thành hook dữ liệu + component nhỏ; đã xoá legacy.css. Đã kiểm tra bằng ảnh chụp (dữ liệu giả lập) desktop + mobile.
- Sửa lỗi Leader không thấy ai khi "Thêm thành viên" (dùng `GET /projects/:id/members`).
- Quy trình 6 bước (todo → in_progress → internal_review → client_review ⇄ revision → done), vai trò designer/editor/content_writer (bỏ staff), liên kết task `previousTaskId` + nút "Tạo task tiếp theo". API 61 test, web lint/build đạt.
- Schema dùng `SchemaTypes.ObjectId` (hết Mixed); đã bỏ script migration và code tương thích dữ liệu cũ (lọc `$in` ObjectId/string, tự gắn task legacy vào đợt). **Database sẽ được xoá và tạo lại bằng `pnpm --filter api seed`.** Giữ tương thích cookie `refresh_token` cũ vì nằm ở trình duyệt, không ở DB.
- Vai trò workspace đã bổ sung Leader, Content, Edit, Design trong shared enum và form quản lý nhân sự; đang xác nhận các luồng thêm thành viên dự án/backend áp dụng vai trò mới nhất quán.
- Đã dựng route frontend Dự án, Thông báo và Workload; “Việc của tôi” đã tải task theo API và hành động tiếp nhận/báo bận/nộp duyệt gọi backend thật.
- Trang Dự án đã thêm thao tác tạo/sửa/lưu trữ/khôi phục và thêm thành viên theo quyền Admin/Leader project; danh sách hỗ trợ tab đang hoạt động/đã lưu trữ.
- Đã thống nhất kiểm tra nhân sự dự án theo active + workspace, loại Admin/Client thay vì hardcode role Staff/Leader/Content/Edit/Design.
- Notifications được tạo khi user được gán vào project hoặc project được chỉnh sửa; actor không tự nhận, thông báo có projectId.
- Frontend MVP 1a: tiếp tục hoàn thiện UI nội bộ bằng mock data, ưu tiên Trang chủ Leader/Bảng Kanban; `/team` và auth đã kết nối API, “Việc của tôi” hiện vẫn dùng mock data.
- Các màn hình nghiệp vụ khác chưa kết nối API; ưu tiên hoàn thiện trải nghiệm trước khi nối các endpoint còn thiếu.

## Tiếp theo
1. Kiểm thử tích hợp các endpoint chu kỳ, index unique và notification trên MongoDB dev; unit test/build không thay thế bước này.
2. Đặc tả Trang chủ Leader; tiếp tục các màn hình MVP theo design docs.
3. Trước khi mở `/portal`: bổ sung API/permission riêng cho `client`, lọc theo `clientIds` và `clientVisible`, giới hạn comment `visibility=client`; không dùng trực tiếp API task nội bộ cho khách.
