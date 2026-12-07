# API contract (MVP nền tảng)

Base URL: `/api`. Swagger UI: `/docs`. API xác thực bằng cookie `qcc_access`
(httpOnly), hoặc header `Authorization: Bearer <accessToken>`.
`qcc_refresh` chỉ được gửi đến `/api/auth`.

## Chạy local

1. Cài pnpm 10, sao chép `apps/api/.env.example` thành `apps/api/.env` rồi thay
   hai JWT secret bằng chuỗi ngẫu nhiên riêng (ít nhất 32 ký tự), đặt mật khẩu
   seed dài ít nhất 12 ký tự.
2. Chạy `docker compose up -d mongodb`, sau đó `pnpm install`.
3. Tạo workspace và admin đầu tiên bằng `pnpm --filter @qcc/api seed`.
4. Chạy API bằng `pnpm --filter @qcc/api dev`; mở Swagger tại `http://localhost:3001/docs`.
5. Đăng nhập qua `POST /api/auth/login` với thông tin seed.
6. Chạy frontend bằng `pnpm --filter @qcc/web dev` và mở
   `http://localhost:3000/login`.

Seed và API nạp cấu hình từ `apps/api/.env`. Không dùng secret/mật khẩu trong
`.env.example` ở môi trường thật.

## Auth

| Method | Endpoint | Request | Response | Lỗi chính |
|---|---|---|---|---|
| POST | `/auth/login` | `{ email, password }` | `{ accessToken, user, member }`; đặt access/refresh cookie | `UNAUTHORIZED`, `VALIDATION_FAILED` |
| POST | `/auth/refresh` | cookie `qcc_refresh` (tạm nhận alias cũ `refresh_token`) | `{ success: true, accessToken }`; xoay token và cookie | `UNAUTHORIZED` |
| POST | `/auth/logout` | — | `{ success: true }`; xóa cookie mới và alias cũ | — |
| GET | `/auth/me` | access cookie hoặc Bearer token | `{ _id, email, name, avatar, role, workspaceId }` | `UNAUTHORIZED` |

`GET /auth/me` trả `memberId` cùng `_id`, `email`, `name`, `avatar`, `role` và
`workspaceId`; frontend dùng dữ liệu này để khôi phục membership sau refresh.

## Người dùng, workspace và thành viên

| Method | Endpoint | Quyền | Response | Lỗi chính |
|---|---|---|---|---|
| GET | `/users/me` | thành viên đã đăng nhập | thông tin hồ sơ hiện tại | `UNAUTHORIZED`, `NOT_FOUND` |
| POST | `/users` | admin | `{ email, name, password, role }` → `{ user, member }`; tạo user và gắn vào workspace hiện tại | `CONFLICT`, `FORBIDDEN`, `VALIDATION_FAILED` |
| GET | `/workspaces/current` | thành viên workspace | workspace hiện tại và `modules` | `FORBIDDEN`, `NOT_FOUND` |
| GET | `/members` | admin | danh sách thành viên cùng workspace | `FORBIDDEN` |
| POST | `/members` | admin | `{ email, name, password, role }` → member mới (tạo user kèm theo, giữ tương thích) | `CONFLICT`, `VALIDATION_FAILED` |
| PATCH | `/members/:id` | admin | `{ name?, email?, password?, role?, active? }`; name/email/password cập nhật tài khoản dùng chung toàn hệ thống, password mới tối thiểu 12 ký tự và không bao giờ trả về | Email phải duy nhất toàn hệ thống; role chỉ cập nhật membership hiện tại; không cho Admin tự hạ quyền hoặc tạm ngưng chính mình; `CONFLICT`, `NOT_FOUND`, `FORBIDDEN`, `VALIDATION_FAILED` |

Admin đầu tiên được tạo bằng lệnh `pnpm --filter @qcc/api seed`; lệnh yêu cầu
cấu hình seed trong `.env` và không ghi đè email đã tồn tại.

Frontend gọi API qua same-origin proxy `/api` của Next.js; proxy chuyển tiếp
đến `NEXT_PUBLIC_API_URL` (mặc định `http://localhost:3001/api`). Cookie
httpOnly vì thế được gửi cùng origin, còn access token chỉ giữ trong React
memory và không lưu localStorage. Backend ưu tiên `qcc_refresh`, đồng thời
chấp nhận cookie cũ `refresh_token` để chuyển phiên hiện hữu sang tên chuẩn
khi refresh thành công. Khi khởi động, frontend gọi refresh rồi
`GET /auth/me` để khôi phục phiên; các trang nội bộ thuộc nhóm route `(app)`
chỉ render sau khi xác thực. Refresh tự chạy trước khi access token hết hạn.
`COOKIE_DOMAIN` chỉ nên là hostname/URL chứa hostname; giá trị localhost/IP
được bỏ qua để dùng host-only cookie.
Nếu API chạy ở URL khác,
sao chép `apps/web/.env.example` thành `apps/web/.env.local`, cập nhật URL rồi
khởi động lại frontend.

Với client không dùng cookie, lấy `accessToken` từ login, gửi header
`Authorization: Bearer <accessToken>` cho các API cần đăng nhập; sau khi refresh
thì thay bằng `accessToken` mới trong response. Access token hết hạn sau 15 phút.

## Projects

Project là thực thể độc lập trong workspace dùng để gom task; API hiện tại
không yêu cầu Client. `leaderIds` và `memberIds` là userId của Staff đang hoạt
động trong cùng workspace; Leader không đồng thời nằm trong memberIds.
`supervisorIds` là danh sách tùy chọn các Admin active trong cùng workspace;
đây chỉ là phân công theo dõi, không cấp thêm quyền.

Admin tạo project và gán ít nhất một Leader. Admin cập nhật thông tin/Leader
và lưu trữ project. Leader của project được thêm thành viên; staff có thể đọc
danh sách project nội bộ nhưng không quản lý project nếu không phải Leader.

| Method | Endpoint | Quyền | Request | Response | Lỗi chính |
|---|---|---|---|---|---|
| POST | `/projects` | admin | `{ name, leaderIds, serviceType?, memberIds?, supervisorIds? }` | project mới, `archived=false`; supervisorIds chỉ nhận Admin active cùng workspace | `FORBIDDEN`, `VALIDATION_FAILED` |
| GET | `/projects` | admin/staff | — | danh sách project chưa archive trong workspace | `FORBIDDEN` |
| GET | `/projects/:id` | admin/staff | — | chi tiết project cùng workspace | `NOT_FOUND`, `FORBIDDEN` |
| GET | `/projects/:id/team` | admin/staff có quyền đọc project | — | danh sách thành viên project: `{ userId, name, avatar?, role, active }[]` | `NOT_FOUND`, `FORBIDDEN` |
| PATCH | `/projects/:id` | admin | `{ name?, serviceType?, leaderIds?, supervisorIds? }` | project đã cập nhật; supervisorIds có thể đổi/xóa danh sách Admin giám sát | `NOT_FOUND`, `VALIDATION_FAILED` |
| POST | `/projects/:id/members` | admin hoặc Leader của project | `{ memberIds: string[] }` | project với memberIds đã thêm (không trùng) | `NOT_FOUND`, `FORBIDDEN`, `VALIDATION_FAILED` |
| POST | `/projects/:id/archive` | admin | — | project `archived=true` | `NOT_FOUND`, `FORBIDDEN` |
| POST | `/projects/:id/restore` | admin | — | project `archived=false` | `NOT_FOUND`, `FORBIDDEN` |

Khi tạo project hoặc thêm member/Leader/Admin giám sát, API tạo thông báo riêng
cho user vừa được gán. Khi cập nhật thông tin hoặc phân công, các user đang
thuộc project được thông báo; người thực hiện thay đổi không tự nhận thông báo.
Thông báo liên kết với `projectId` để mở rộng điều hướng trực tiếp tới project
sau này.

Không thể đọc hoặc tạo task trong project đã archive. Archive project không
xóa cứng project/task; Admin có thể restore project để truy cập lại các task.

### Chu kỳ dự án

Admin hoặc Leader của project tạo/quản lý chu kỳ; mọi thành viên nội bộ có thể
xem. Mỗi project chỉ có một chu kỳ active. Khi tạo chu kỳ, các task active chưa
có `cycleId` được gắn vào chu kỳ đó; task tạo mới tự nhận chu kỳ active. Task
thuộc chu kỳ đã nghiệm thu chỉ đọc được.

| Method | Endpoint | Quyền | Request / Response | Lỗi chính |
|---|---|---|---|---|
| GET | `/projects/:id/cycles` | admin/staff đọc project | chu kỳ mới nhất trước; chỉ Admin nhận `reportSnapshot`, `acceptedBy` và `acceptanceNote`, role khác nhận chu kỳ đã loại thông tin báo cáo; khi có chu kỳ active, task báo cáo còn thiếu được tự bổ sung | `NOT_FOUND`, `FORBIDDEN` |
| POST | `/projects/:id/cycles` | admin/Leader project | `{ name, startDate, acceptanceDueDate }` → chu kỳ active, sequence tăng tự động; tự tạo task báo cáo tiến độ cho từng Leader vào mỗi thứ Hai trong chu kỳ và một task tổng kết hạn ngày nghiệm thu | `CONFLICT`, `VALIDATION_FAILED` |
| POST | `/projects/:id/cycles/:cycleId/delay-requests` | Leader project | `{ reason }`; gửi thông báo Admin khi đã đến hạn và còn task chưa xong | `PROJECT_CYCLE_DELAY_NOT_DUE`, `PROJECT_CYCLE_NO_TASKS_TO_DELAY`, `PROJECT_CYCLE_DELAY_PENDING` |
| POST | `/projects/:id/cycles/:cycleId/delay-requests/:requestId/approve` | admin | `{ note? }` → duyệt và báo Leader | `NOT_FOUND`, `FORBIDDEN`, `INVALID_TASK_TRANSITION` |
| POST | `/projects/:id/cycles/:cycleId/delay-requests/:requestId/reject` | admin | `{ note }` (bắt buộc) → từ chối, giữ nguyên hạn và báo Leader | `NOT_FOUND`, `FORBIDDEN`, `VALIDATION_FAILED` |
| POST | `/projects/:id/cycles/:cycleId/delay-requests/:requestId/date` | Leader project | `{ acceptanceDueDate }` → chỉ áp dụng sau duyệt; ngày mới phải trong tương lai và sau hạn hiện tại; cập nhật hạn task tổng kết và bổ sung task báo cáo cho các ngày thứ Hai mới | `PROJECT_CYCLE_DELAY_NOT_APPROVED`, `VALIDATION_FAILED` |
| POST | `/projects/:id/cycles/:cycleId/accept` | admin/Leader project | `{ note? }` → đóng chu kỳ và lưu snapshot số task, trạng thái, người phụ trách, task trễ hạn | `PROJECT_CYCLE_TASKS_INCOMPLETE`, `PROJECT_CYCLE_DELAY_PENDING` |

Task chưa hoàn thành chặn nghiệm thu. Delay request có trạng thái
`pending|approved|rejected|applied`; Admin duyệt/từ chối với audit trail, Leader
chọn hạn mới sau duyệt. Mọi endpoint đều kiểm tra workspace và quyền project
trong service; thao tác với task của chu kỳ đã nghiệm thu bị từ chối.

## Task

Mọi truy vấn task chỉ đọc trong workspace của actor; task đã lưu trữ không
xuất hiện trong danh sách hoặc endpoint chi tiết. `projectId` phải trỏ tới
project đang hoạt động trong cùng workspace. Người được giao/cộng tác viên
phải là Staff đang hoạt động và là Leader hoặc Member của project.

Admin có toàn quyền task. Leader chỉ quản lý/duyệt task của project mình;
nhân viên đọc task nội bộ, chỉ nhận/báo bận/nộp duyệt và kéo task được giao.
Nhân viên không được kéo sang `client_review`, `done`. Project
Leader có thể kéo mọi task trong project. Quyền được kiểm tra ở service sau
khi nạp project, không dựa riêng vào decorator.

| Method | Endpoint | Quyền | Request | Response | Lỗi chính |
|---|---|---|---|---|---|
| POST | `/tasks` | admin/Leader của project | `{ title, projectId, ownerId, reviewerId?, description?, clientId?, collaboratorIds?, dueDate?, taskType?, airAt?, previousTaskId? }` – `reviewerId`: người duyệt nội bộ (thành viên dự án, khác `ownerId`; trống = Leader duyệt; PATCH gửi `null` để bỏ) | Chỉ tạo khi project có chu kỳ active; `previousTaskId` (task trước trong chuỗi) phải cùng project, chưa lưu trữ, không sửa được sau khi tạo; task mới ở `todo`, acceptance `pending`, tự gắn `cycleId`; nếu có `dueDate`/`airAt`, ngày theo múi giờ `Asia/Ho_Chi_Minh` phải nằm trong `[startDate, acceptanceDueDate]`; taskType mặc định `normal`; `publication` bắt buộc `airAt`; tạo thông báo cho người được giao (trừ người tạo) | `FORBIDDEN`, `PROJECT_CYCLE_REQUIRED`, `PROJECT_CYCLE_DATE_OUT_OF_RANGE`, `VALIDATION_FAILED`, `NOT_FOUND` |
| GET | `/tasks?projectId=...` | admin/staff | query tùy chọn `ownerId`, `reviewerId`, `statusType`, `cycleId`, `taskType`, `dueFrom`, `dueTo` (ISO date) | danh sách task chưa lưu trữ theo position, gồm `cycleId`, `taskType`, `airAt`; dữ liệu cũ thiếu cờ `archived` vẫn được xem là chưa lưu trữ | `FORBIDDEN`, `VALIDATION_FAILED`, `NOT_FOUND` |
| GET | `/tasks/:id` | admin/staff | — | chi tiết task | `NOT_FOUND`, `FORBIDDEN` |
| PATCH | `/tasks/:id` | admin/Leader của project | các trường task có thể sửa, gồm `taskType`/`airAt`, không gồm `projectId`/`cycleId`/workflow; publication cần `airAt`; ngày hoàn thành và air phải nằm trong đợt | task đã cập nhật | `NOT_FOUND`, `FORBIDDEN`, `PROJECT_CYCLE_DATE_OUT_OF_RANGE`, `VALIDATION_FAILED` |
| GET | `/tasks/:id/attachments` | người đọc được task | — | `{ _id, kind: "link", provider, url, name, createdBy, createdAt }[]` theo thứ tự thêm | `NOT_FOUND`, `FORBIDDEN` |
| POST | `/tasks/:id/attachments` | Admin, Leader dự án, người phụ trách, người phối hợp | `{ url, name? }` – `url` http(s); `name` trống thì đặt theo nguồn (Google Drive/Docs/Sheets/Slides/Forms, Figma, Canva, "Liên kết") | attachment vừa tạo; `provider` tự nhận diện từ URL; task tăng `attachmentCount`; ghi activity `task.attachment_added`; tối đa 50 link/task; chỉ khi đợt còn active | `VALIDATION_FAILED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT` (đợt đã nghiệm thu) |
| DELETE | `/tasks/:id/attachments/:attachmentId` | Admin, Leader dự án, người đã thêm link | — | `{ success: true }`; giảm `attachmentCount`; activity `task.attachment_removed` giữ tên + URL đã gỡ | `NOT_FOUND`, `FORBIDDEN` |
| GET | `/tasks/:id/comments` | người đọc được task | — | `{ _id, taskId, authorId, authorName, body, deleted, createdAt }[]` cũ → mới (đã xoá thì `body` rỗng, `deleted=true`) | `NOT_FOUND`, `FORBIDDEN` |
| POST | `/tasks/:id/comments` | mọi nhân sự nội bộ | `{ body }` (1–5000 ký tự) | bình luận vừa tạo; task tăng `commentCount`; activity `task.commented`; thông báo `task.commented` cho người làm, người phối hợp, người duyệt (hoặc Leader nếu chưa chọn), người đã bình luận trước (trừ người viết) | `VALIDATION_FAILED`, `NOT_FOUND` |
| DELETE | `/tasks/:id/comments/:commentId` | người viết, Admin | — | `{ success: true }`; ẩn nội dung (đặt `deletedAt`), giảm `commentCount` | `NOT_FOUND`, `FORBIDDEN` |
| POST | `/tasks/:id/archive` | admin/Leader của project | — | task đã `archived=true` | `NOT_FOUND`, `FORBIDDEN` |
| POST | `/tasks/:id/accept` | người được giao | — | acceptance `accepted`; task đang `todo` tự chuyển `in_progress` | `NOT_FOUND`, `FORBIDDEN`, `INVALID_TASK_TRANSITION` |
| POST | `/tasks/:id/reschedule` | người phụ trách, Leader dự án, Admin | `{ dueDate, reason?, accept? }` | **Người phụ trách** (không phải Leader): bắt buộc `reason`, tạo yêu cầu `dueDateHistory { status: pending }` – deadline CHƯA đổi; `accept: true` khi đang chờ tiếp nhận → nhận việc ngay + gửi yêu cầu. **Leader/Admin**: đổi `dueDate` ngay (entry `approved`) – riêng task đã quá hạn (chưa báo bận) ở dự án có giám sát và người dời không phải giám sát → entry `leader_approved`, chờ giám sát xác nhận; task bị báo bận → `acceptance` về `pending` (giao lại cùng người). Hạn mới phải trong đợt | `NOT_FOUND`, `FORBIDDEN`, `INVALID_TASK_TRANSITION` (task đã xong, chưa nhận việc, accept sai trạng thái), `TASK_RESCHEDULE_PENDING` (đang có yêu cầu chờ duyệt), `VALIDATION_FAILED` (thiếu lý do, trùng hạn cũ), `PROJECT_CYCLE_DATE_OUT_OF_RANGE`, `PROJECT_CYCLE_LOCKED` |
| POST | `/tasks/:id/reschedule-requests/:requestId/review` | Leader dự án, Admin; bước cuối khi quá hạn: người giám sát | `{ approved: boolean, note? }` | Trước hạn (hoặc dự án không có giám sát): duyệt → `dueDate` = hạn xin, entry `approved`; từ chối → `rejected`. **Deadline hiện tại đã qua + dự án có `supervisorIds`**: Leader (không phải giám sát) duyệt → entry `leader_approved` (`leaderReviewedBy/At/Note`), deadline CHƯA đổi, vẫn tính trễ; người giám sát xác nhận → `approved` + đổi `dueDate`, hoặc từ chối. Người giám sát quyết định được ở mọi bước | `NOT_FOUND`, `FORBIDDEN`, `TASK_RESCHEDULE_NEEDS_SUPERVISOR` (Leader thao tác bước chờ giám sát), `INVALID_TASK_TRANSITION`, `PROJECT_CYCLE_DATE_OUT_OF_RANGE` |
| GET | `/tasks/calendar?from&to[&projectId][&ownerId]` | chỉ Admin (`CalendarRead`) | – | Task của dự án đang hoạt động có `dueDate` hoặc (`publication`) `airAt` trong khoảng (tối đa 62 ngày), kèm `projectName`, `ownerName`, `ownerRole` | `FORBIDDEN`, `VALIDATION_FAILED` (khoảng ngược / quá dài) |
| POST | `/tasks/:id/aired` | người phụ trách, Leader dự án, Admin | `{ aired: boolean, url? }` | Xác nhận đã air → `airedAt`, `airedBy`, `airedUrl` (huỷ: aired=false). Chỉ task `publication` đã `done` | `TASK_NOT_AIRABLE`, `FORBIDDEN`, `VALIDATION_FAILED` (link không http/https), `PROJECT_CYCLE_LOCKED` |
| PUT | `/projects/:id/cycles/:cycleId/kpi-targets` | Leader dự án, Admin | `{ kpiTargets: [{ contentType: post\|video, target }] }` | Đợt (đang chạy) kèm `kpiProgress[{contentType,target,planned,aired}]`; target 0 = bỏ | `FORBIDDEN`, `INVALID_TASK_TRANSITION` (đợt đã nghiệm thu), `VALIDATION_FAILED` |
| POST | `/projects/:id/cycles/:cycleId/kpi-confirm` | người giám sát dự án | `{ note? }` | `kpiResult.status = confirmed` (+ confirmedBy/At/Note), báo Leader | `FORBIDDEN`, `INVALID_TASK_TRANSITION` (chưa nghiệm thu / đã chốt) |
| GET | `/dashboard/overview` | Admin (`DashboardRead`) | – | `{ generatedAt, month, counts{activeProjects, projectsWithoutCycle, openTasks, overdue, dueToday, dueNext7Days, pendingAcceptance, declined, internalReview, clientReview, revision, doneThisMonth, onTimeRate, lateThisMonth}, statusBreakdown[], attention{rescheduleRequests[], cycleDelays[], declinedTasks[]}, projects[{…, cycle{daysLeft}, total, done, overdue, clientReview, progress}], clientWaits[], people[] }` – chỉ tính task thuộc đợt đang thực hiện; quá hạn không tính task báo bận | `FORBIDDEN` |
| GET | `/tasks/workload/kpi?month=YYYY-MM` | Admin (mọi dự án), Leader (dự án mình) | – | `{ month, rows: [{ userId, name, role, assigned, onTime, late, lateOpen, notDue, excused, rejected, declined, onTimeRate, lateTasks[] }] }`. Task có deadline trong tháng (giờ VN); đúng hạn = `deliveredAt` (lần đầu nộp duyệt) ≤ ngày deadline hiện tại; `lateOpen` = chưa nộp và đã qua hạn; `excused`/`rejected` = yêu cầu dời của chính người đó được duyệt/bị từ chối; `declined` = số lần báo bận | `FORBIDDEN`, `VALIDATION_FAILED` |
| POST | `/tasks/:id/decline` | người được giao | `{ reason }` (bắt buộc) | acceptance `declined` kèm lý do | `NOT_FOUND`, `FORBIDDEN`, `INVALID_TASK_TRANSITION`, `VALIDATION_FAILED` |
| POST | `/tasks/:id/submit` | người được giao | `{ note? }` | chỉ từ `in_progress`/`revision` (đã tiếp nhận) → `internal_review` | `NOT_FOUND`, `FORBIDDEN`, `INVALID_TASK_TRANSITION` |
| POST | `/tasks/:id/review` | admin/Leader của project/người duyệt của task (`reviewerId`) | `{ result: "approved" \| "revision_required", note? }` | đạt → `client_review`; trả về → `revision` | `NOT_FOUND`, `FORBIDDEN`, `INVALID_TASK_TRANSITION` |
| POST | `/tasks/:id/client-review` | admin/Leader của project (MVP ghi nhận thủ công) | `{ result: "approved" \| "revision_required", note? }` | đạt → `done` (ghi `completedAt`); trả về → `revision` | `NOT_FOUND`, `FORBIDDEN`, `INVALID_TASK_TRANSITION` |
| POST | `/tasks/:id/move` | admin/Leader của project; nhân viên chỉ task của mình | `{ statusType, afterTaskId?, beforeTaskId? }` | task được chuyển và position fractional được tính trên server | `NOT_FOUND`, `FORBIDDEN`, `TASK_COLUMN_LOCKED`, `INVALID_TASK_TRANSITION` |

Các thay đổi task thành công đều tạo activity cùng workspace/project/task,
actor, loại hoạt động và dữ liệu thay đổi. `statusChangedAt` cập nhật khi
chuyển cột; các quyết định duyệt được lưu vào `reviewHistory`, và trả về
chỉnh sửa tăng `revisionCount`. Không cho sửa trạng thái qua `PATCH`; dùng
workflow action hoặc `/move` để tránh bỏ qua các bước duyệt.

## Dự án, thông báo và workload

| Method | Endpoint | Quyền | Response |
|---|---|---|---|
| GET | `/projects` | admin/staff | danh sách project đang hoạt động |
| GET | `/notifications` | thành viên workspace | tối đa 100 thông báo mới nhất của actor |
| POST | `/notifications/:id/read` | chủ sở hữu thông báo | thông báo đã đánh dấu `readAt` |
| POST | `/notifications/read-all` | thành viên workspace | số thông báo được cập nhật |
| GET | `/tasks/workload` | admin hoặc Leader của project | tổng hợp task theo người được giao: `{ userId, name, email, role, total, pending, overdue, dueToday, inProgress, done }[]` (`role` = vai trò workspace, null nếu không còn member) |

`GET /tasks` hỗ trợ bỏ `projectId` để lấy task toàn workspace; query `ownerId`
được frontend dùng cho trang “Việc của tôi”. Task truy vấn qua danh sách workspace
vẫn tuân theo quyền và lọc `workspaceId`/`archived=false`.

### Thông báo người duyệt
Khi task vào `internal_review` (nộp duyệt hoặc kéo vào cột), API tạo thông báo `task.review_requested` ("Có bài cần duyệt") cho `reviewerId`, nếu trống thì cho các Leader dự án. Đổi người duyệt khi task đang chờ duyệt cũng báo người duyệt mới.

### Danh sách thông báo (`GET /notifications`)
Trả 100 thông báo mới nhất: `{ _id, type, title, body, readAt?, createdAt, projectId?, projectName?, taskId?, taskTitle?, taskStatusType?, projectCycleId?, cycleName?, actorId?, actorName? }`.
Tên dự án / task / đợt / người thực hiện lấy theo dữ liệu hiện tại (thông báo cũ cũng có ngữ cảnh). Người nhận theo loại:
`task.created` người phụ trách (cả khi đổi người phụ trách) · `task.accepted` Leader dự án · `task.declined` Leader dự án + người giám sát (`supervisorIds`) + người giao việc (`createdBy`) ·
`task.reschedule_requested` Leader + người giám sát + người giao việc (cần duyệt) · `task.reschedule_needs_supervisor` người giám sát (cần xác nhận) + người xin · `task.reschedule_reviewed` người xin + người thực hiện, kèm Leader + người giám sát · `task.rescheduled` Leader/Admin dời trực tiếp → người phụ trách + người giám sát ·
`task.review_requested` người duyệt/Leader · `task.reviewed`, `task.client_reviewed` người phụ trách + phối hợp (kèm góp ý) ·
`task.moved` người phụ trách (ghi trạng thái cũ → mới, bỏ qua khi chỉ đổi thứ tự trong cột) · `task.commented` xem mục bình luận.
Tệp S3 (2026-12-07): `POST /tasks/:id/uploads` `{ name, mimeType, size, inline? }` → `{ attachment, uploadUrl }` (inline = ảnh trong mô tả/bình luận: ai bình luận được; đính kèm: như thêm link) ·
`POST /projects/:id/uploads` (ảnh trong mô tả lúc tạo task: người tạo task) · trình duyệt `PUT uploadUrl` (header `Content-Type` = mimeType) ·
`POST /uploads/:attachmentId/complete` (chính người tải) → attachment (`kind: file, mimeType, size, uploadedAt`) · `GET /files/:id[?download=1]` → 302 tới link S3 tạm.
Lỗi: `STORAGE_NOT_CONFIGURED`, `FILE_TOO_LARGE` (>20 MB), `FILE_TYPE_NOT_ALLOWED`, `UPLOAD_INCOMPLETE`. `GET /tasks/:id/attachments` trả cả link và tệp (bỏ ảnh inline, tệp tải dở).
`description` (task) và `body` (bình luận) nhận HTML, được làm sạch; văn bản thường tự đổi sang `<p>`.
Zalo – theo dõi tin: `GET /zalo/tasks/:taskId/deliveries` (nhân sự nội bộ) → `[{ userId, name, type, status: sent|failed|not_linked, error, sentAt, openedAt, total }]` (tin gần nhất mỗi người) ·
`POST /zalo/deliveries/:id/opened` (chính người nhận; web tự gọi khi URL có `?z=`) → `{ success }` · `GET /zalo/admin/status` trả thêm `unlinkedMembers: [{ userId, name, role }]`.
Thông báo hệ thống do nhắc việc tự động (không có `actorId`): `task.due_soon` người phụ trách (16:00, hạn ngày mai chưa nộp) · `task.overdue_escalated` Leader (quá hạn 1 ngày) / người giám sát hoặc Admin (3 ngày) · `task.acceptance_reminder` người phụ trách (giao 4 giờ chưa tiếp nhận) · `task.acceptance_overdue` Leader (24 giờ). Bản tin 8:00 chỉ gửi Zalo, không tạo thông báo web.

### Các vòng duyệt & góp ý (2026-11-26)
- Task trả thêm `submissionHistory[{ by, note, at }]`: mỗi lần `POST /tasks/:id/submit` thêm 1 phần tử (1 vòng mới); `submissionNote` vẫn là ghi chú lần nộp gần nhất.
- `POST /tasks/:id/review` và `/client-review` với `result = revision_required` bắt buộc `note` không rỗng → lỗi `REVIEW_NOTE_REQUIRED` (400).
- Giao diện gom `submissionHistory` + `reviewHistory` theo thời gian: mỗi lần nộp mở 1 vòng, các lần duyệt sau đó thuộc vòng đó.

### Cần bạn xử lý (`GET /dashboard/inbox`) – 2026-11-26
Mọi nhân sự nội bộ. Trả `[{ kind, projectId, projectName, taskId?, cycleId?, title, fromUserId?, fromName?, note?, dueDate?, newDueDate?, at }]`, cũ nhất trước.
`kind` (`InboxItemKind`): `review` (task Duyệt nội bộ – người duyệt của task, không có thì Leader; không gồm task của chính mình) · `reschedule` (xin dời chờ duyệt – Leader + người giám sát) · `reschedule_supervisor` (Leader đã duyệt, chờ giám sát – người giám sát) · `declined` (báo bận – Leader + người giám sát) · `kpi_confirm` (đợt đã nghiệm thu chờ chốt KPI – người giám sát) · `cycle_delay` (xin gia hạn đợt – Admin là người giám sát dự án, dự án không có giám sát thì mọi Admin). Chỉ dự án đang hoạt động, task thuộc đợt đang chạy.
Web: link `/projects/:id?task=` hoặc `/projects/:id?cycle=` (mở thẳng đúng đợt).

### Đội ngũ & tài liệu dự án (2026-11-26)
- `GET /projects/:id/team` trả thêm người giám sát; mỗi người có `projectRole` (`ProjectRole`: leader | member | supervisor), xếp Leader → thành viên → giám sát.
- Người phụ trách / người duyệt / người phối hợp của task: bất kỳ ai trong dự án (leaderIds, memberIds, supervisorIds), tài khoản active, không phải khách hàng (Admin được phép).
- `GET /projects/:id/attachments` (ai xem được dự án), `POST /projects/:id/attachments` `{ url, name? }` và `DELETE /projects/:id/attachments/:attachmentId` (Leader dự án, Admin – `ProjectsAttachmentsManage`). Lưu chung collection `attachments` với `taskId` trống; tối đa 50 link; ghi activity `project.attachment_added/removed` (activity cấp dự án, `taskId` trống).

### Không tự duyệt deadline task của mình (2026-11-29)
- `POST /tasks/:id/reschedule`: người gọi là người phụ trách task → luôn tạo yêu cầu `pending` (bắt buộc `reason`), kể cả Admin/Leader. Chỉ Leader/Admin dời task của người khác mới có hiệu lực ngay.
- `POST /tasks/:id/reschedule-requests/:requestId/review`: người xin hoặc người phụ trách task → `RESCHEDULE_SELF_REVIEW` (403). Bước xác nhận cuối (task quá hạn): người giám sát khác người phụ trách; nếu giám sát duy nhất là người phụ trách → Admin khác.
- `PATCH /tasks/:id` đổi `dueDate` khi người gọi là người phụ trách và đã tiếp nhận → `OWN_TASK_DUE_DATE_LOCKED` (403).

### Khách hàng tiềm năng / brief landing page (2026-12-06)
- `POST /public/briefs` – công khai (`@Public`), body = `BriefValues` của form landing (+ `website` ô ẩn chống bot, `pageUrl`, `utm`). `201 { success: true }`; `429` quá 5 lần/10 phút/IP; trùng email+SĐT trong 10 phút không tạo mới. Lưu collection `leads`, thông báo `lead.created` (có `leadId`) cho mọi Admin. Chi tiết tích hợp: docs/landing-brief-api.md
- Admin (`Action.LeadsManage`): `GET /leads?status&q&page&limit` → `{ items, total, page, limit, counts{status:n} }` · `GET /leads/:id` (kèm `notes[]` có `byName`, `assigneeName`) · `PATCH /leads/:id { status?, assigneeId?|null }` (đổi trạng thái tự ghi note `kind=status`, đặt `contactedAt`/`closedAt`) · `POST /leads/:id/notes { body }` (lead đang `new` → tự chuyển `contacted`).
- `LeadStatus`: new | contacted | proposal | won | lost.
- `GET /dashboard/overview` trả thêm `leads: { newCount, thisMonth, recent[5]{ leadId, brand, industry, name, phone, budget, package, status, createdAt } }` (khung Khách hàng tiềm năng ở Tổng quan).

### Zalo Bot (2026-12-07) – chi tiết docs/zalo-bot.md
- Cá nhân (mọi nhân sự): `GET /zalo/me` → `{ enabled, botUrl, linked, displayName, linkedAt }` · `POST /zalo/me/link-code` → `{ code, expiresAt, botUrl }` (mã 6 số, 15 phút) · `DELETE /zalo/me`.
- Nhóm dự án: `GET /zalo/projects/:projectId` (ai xem được dự án) · `POST /zalo/projects/:projectId/link-code`, `DELETE /zalo/projects/:projectId` (Leader dự án, Admin).
- Admin (`IntegrationsManage`): `GET /zalo/admin/status` (getMe + số liên kết) · `POST /zalo/admin/webhook` (setWebhook `{API_PUBLIC_URL}/api/zalo/webhook`).
- `POST /zalo/webhook` – công khai, header `X-Bot-Api-Secret-Token` = `ZALO_BOT_WEBHOOK_SECRET`; tin chứa mã 6 số → kết nối (chat riêng ↔ tài khoản, nhóm ↔ dự án), bot trả lời.
- Gửi: thông báo loại `ZALO_PERSONAL_NOTIFICATION_TYPES` → Zalo cá nhân; việc mới / đã air / khách duyệt / nghiệm thu → nhóm dự án.

