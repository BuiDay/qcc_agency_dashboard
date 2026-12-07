// Nội dung trang "Quy định": viết theo đúng chức năng và ràng buộc hệ thống đang áp dụng.
// Sửa câu chữ tại đây; khi đổi quy tắc trong code (quyền, quy trình, KPI) phải cập nhật file này.
import type { LucideIcon } from 'lucide-react';
import {
  BadgeCheck,
  BellRing,
  BookOpenText,
  CalendarClock,
  CalendarRange,
  Hand,
  KanbanSquare,
  MessagesSquare,
  Radio,
  ShieldCheck,
  Target,
  UsersRound,
} from 'lucide-react';

/** Nhóm người đọc: dùng để lọc "quy định dành cho tôi" */
export type RuleAudience = 'staff' | 'leader' | 'admin' | 'supervisor';

export const AUDIENCE_LABELS: Record<RuleAudience, string> = {
  staff: 'Nhân viên',
  leader: 'Leader',
  admin: 'Admin',
  supervisor: 'Người giám sát',
};

export interface Rule {
  text: string;
  /** Giải thích thêm / ví dụ (tuỳ chọn) */
  note?: string;
  /** Áp dụng cho ai; bỏ trống = mọi người */
  audience?: RuleAudience[];
  /** Quy định quan trọng (ảnh hưởng KPI, khoá thao tác) – tô nổi bật */
  important?: boolean;
}

export interface RuleSection {
  id: string;
  title: string;
  icon: LucideIcon;
  /** 1 câu tóm tắt mục đích của phần */
  summary: string;
  rules: Rule[];
}

/** 6 điều quan trọng nhất – hiện đầu trang */
export const KEY_RULES: { title: string; text: string; icon: LucideIcon }[] = [
  { icon: Hand, title: 'Phản hồi task được giao', text: 'Bấm “Tiếp nhận” hoặc “Báo bận” kèm lý do. Không để task treo ở “Chờ tiếp nhận”.' },
  { icon: CalendarClock, title: 'Trễ thì xin dời sớm', text: 'Xin dời deadline kèm lý do và chờ duyệt. Chưa được duyệt thì vẫn tính theo hạn cũ.' },
  { icon: Target, title: 'Đúng hạn = nộp duyệt đúng hạn', text: 'KPI tính theo lần nộp duyệt đầu tiên so với deadline, không tính thời gian chờ khách.' },
  { icon: Radio, title: 'Bài lên sóng phải xác nhận', text: 'Bài đã đăng phải bấm “Xác nhận đã air” thì mới được tính vào KPI của đợt.' },
  { icon: KanbanSquare, title: 'Không tự chuyển sang Khách duyệt / Hoàn thành', text: 'Hai bước này do Leader thực hiện sau khi duyệt nội bộ và ghi nhận ý kiến khách.' },
  { icon: MessagesSquare, title: 'Trao đổi trong task', text: 'Góp ý, file, link để trong task để cả team cùng thấy và có lịch sử.' },
];

/** Giải thích từ ngữ dùng trong app */
export const GLOSSARY: { term: string; meaning: string }[] = [
  { term: 'Đợt (chu kỳ)', meaning: 'Khoảng thời gian làm việc của một dự án, thường là 1 tháng. Mỗi dự án chỉ có 1 đợt đang thực hiện.' },
  { term: 'Nghiệm thu', meaning: 'Đóng đợt khi mọi task đã hoàn thành. Số liệu đợt được chốt lại làm báo cáo và không thay đổi nữa.' },
  { term: 'Người giao việc', meaning: 'Người tạo task (Leader hoặc Admin). Được báo khi task bị báo bận hoặc xin dời deadline.' },
  { term: 'Người phụ trách', meaning: 'Người được giao làm task. Mỗi task có đúng 1 người phụ trách và có thể có thêm người phối hợp.' },
  { term: 'Người duyệt', meaning: 'Người duyệt nội bộ của task, ví dụ Senior Designer. Nếu không chọn thì Leader dự án duyệt.' },
  { term: 'Người giám sát', meaning: 'Admin được gán theo dõi dự án. Là người xác nhận dời hạn khi task đã quá hạn và chốt KPI của đợt.' },
  { term: 'Bàn giao', meaning: 'Lần đầu tiên task được nộp duyệt (chuyển sang Duyệt nội bộ). Đây là mốc để tính đúng hạn hay trễ hạn.' },
  { term: 'Đã air', meaning: 'Bài lịch lên bài đã thực sự đăng và đã được bấm “Xác nhận đã air”. Chỉ bài đã air mới tính KPI đợt.' },
];

export const RULE_SECTIONS: RuleSection[] = [
  {
    id: 'vai-tro',
    title: 'Vai trò và quyền hạn',
    icon: UsersRound,
    summary: 'Mỗi người chỉ thao tác trong phạm vi vai trò của mình. Hệ thống tự chặn thao tác vượt quyền.',
    rules: [
      { text: 'Admin quản lý toàn bộ hệ thống: nhân sự, dự án, gán Leader và người giám sát. Admin được làm mọi thao tác trong dự án.', audience: ['admin'] },
      { text: 'Leader được gán theo từng dự án. Một người có thể là Leader ở dự án này và là thành viên ở dự án khác.', audience: ['leader'] },
      { text: 'Leader quản lý dự án mình phụ trách: thêm thành viên, tạo và giao task, duyệt nội bộ, ghi nhận ý kiến khách, kéo thả mọi task, lưu trữ task, mở và nghiệm thu đợt.', audience: ['leader'] },
      { text: 'Nhân viên (Designer, Editor, Content Writer) xem được mọi dự án nội bộ, nhưng chỉ thao tác trên task được giao: tiếp nhận hoặc báo bận, nộp duyệt, thêm link tài liệu, kéo thả task của mình.', audience: ['staff'] },
      { text: 'Nhân viên không tạo task. Cần thêm việc thì báo Leader để Leader tạo và giao.', audience: ['staff'], important: true },
      { text: 'Người duyệt của task được duyệt hoặc trả về ở bước Duyệt nội bộ, nhưng không ghi nhận ý kiến khách.', audience: ['staff', 'leader'] },
      { text: 'Người phụ trách, người duyệt và người phối hợp chọn trong danh sách người của dự án: Leader, thành viên và người giám sát.', audience: ['leader', 'admin'] },
      { text: 'Chỉ Admin xem được trang Tổng quan, Lịch tổng, Nhân sự và Báo cáo nghiệm thu.', audience: ['admin'] },
      { text: 'Mật khẩu do Admin đặt phải có ít nhất 12 ký tự. Admin không tự hạ quyền hay tạm ngưng tài khoản của chính mình.', audience: ['admin'] },
    ],
  },
  {
    id: 'dot-du-an',
    title: 'Đợt dự án và nghiệm thu',
    icon: CalendarRange,
    summary: 'Mọi công việc diễn ra trong một đợt có ngày bắt đầu và hạn nghiệm thu.',
    rules: [
      { text: 'Mỗi dự án chỉ có 1 đợt đang thực hiện tại một thời điểm. Muốn mở đợt mới thì phải nghiệm thu đợt cũ.', audience: ['leader', 'admin'] },
      { text: 'Chỉ tạo được task khi dự án có đợt đang thực hiện. Task mới luôn thuộc đợt đó.', audience: ['leader', 'admin'], important: true },
      { text: 'Hạn hoàn thành và giờ air của task phải nằm trong thời gian của đợt.' },
      { text: 'Khi tạo đợt, hệ thống tự giao cho Leader task “Báo cáo tiến độ” vào mỗi thứ Hai và task “Báo cáo tổng kết” vào ngày nghiệm thu.', audience: ['leader'] },
      { text: 'Chỉ nghiệm thu được khi tất cả task trong đợt đã Hoàn thành.', audience: ['leader', 'admin'], important: true },
      {
        text: 'Đến hạn nghiệm thu mà còn task chưa xong: Leader gửi lý do xin gia hạn. Admin duyệt hoặc từ chối. Được duyệt thì Leader chọn hạn nghiệm thu mới.',
        audience: ['leader', 'admin'],
        note: 'Từ chối thì giữ nguyên hạn nghiệm thu, đợt vẫn mở. Trong lúc chờ duyệt không nghiệm thu được.',
      },
      { text: 'Đợt đã nghiệm thu bị khoá: không sửa, không kéo thả, không thao tác trên task của đợt đó nữa.', important: true },
    ],
  },
  {
    id: 'quy-trinh-task',
    title: 'Quy trình làm task',
    icon: KanbanSquare,
    summary: 'Task đi qua 6 bước: Tiếp nhận công việc → Đang thực hiện → Duyệt nội bộ → Khách duyệt ⇄ Chỉnh sửa → Hoàn thành.',
    rules: [
      { text: 'Bấm “Tiếp nhận” thì task tự chuyển sang Đang thực hiện.', audience: ['staff'] },
      { text: 'Làm xong thì bấm “Nộp duyệt” (có thể kèm ghi chú). Task chuyển sang Duyệt nội bộ và người duyệt (hoặc Leader) nhận thông báo.', audience: ['staff'] },
      { text: 'Duyệt nội bộ: đạt thì task chuyển sang Khách duyệt. Trả về thì task chuyển sang Chỉnh sửa và số vòng sửa tăng thêm 1.', audience: ['leader', 'staff'] },
      { text: 'Leader ghi nhận ý kiến khách: khách duyệt thì task Hoàn thành, khách yêu cầu sửa thì task chuyển sang Chỉnh sửa.', audience: ['leader'] },
      { text: 'Khách góp ý nhiều vòng thì task lặp giữa Khách duyệt và Chỉnh sửa, không tạo task mới. Lịch sử từng vòng được lưu trong task.' },
      { text: 'Trả về chỉnh sửa (duyệt nội bộ hoặc ý kiến khách) bắt buộc ghi góp ý. Góp ý của mọi vòng được lưu trong mục “Các vòng duyệt & góp ý” của task.', audience: ['leader', 'staff'], important: true },
      { text: 'Mỗi lần nộp duyệt là 1 vòng mới. Khi nộp lại, nên ghi rõ đã sửa những gì để người duyệt đối chiếu nhanh.', audience: ['staff'] },
      { text: 'Nhân viên chỉ kéo thả task của mình, và không được thả vào cột Khách duyệt hoặc Hoàn thành. Thả sai thì thẻ tự quay về chỗ cũ.', audience: ['staff'], important: true },
      { text: 'Việc có nhiều bước do nhiều người làm (VD: Brief → Thiết kế) thì tách thành nhiều task. Leader dùng “Tạo task tiếp theo” để nối các task với nhau.', audience: ['leader'] },
      { text: 'Đổi người phụ trách thì task quay về Chờ tiếp nhận, người mới phải tiếp nhận lại.', audience: ['leader'] },
    ],
  },
  {
    id: 'tiep-nhan',
    title: 'Tiếp nhận và báo bận',
    icon: Hand,
    summary: 'Người được giao phải phản hồi để Leader biết việc có người làm hay cần giao lại.',
    rules: [
      { text: 'Được giao task thì chọn 1 trong 3: “Tiếp nhận”, “Nhận & xin dời deadline”, hoặc “Báo bận”.', audience: ['staff'] },
      { text: 'Báo bận bắt buộc ghi lý do. Leader, người giao việc và người giám sát sẽ nhận thông báo.', audience: ['staff'], important: true },
      { text: 'Task bị báo bận: Leader dời deadline rồi giao lại cho người cũ (người đó tiếp nhận lại), hoặc đổi sang người khác trong phần Chỉnh sửa.', audience: ['leader'] },
      { text: 'Báo bận không bị tính là trễ hạn. Số lần báo bận được thống kê riêng trong KPI.' },
    ],
  },
  {
    id: 'deadline',
    title: 'Deadline và xin dời hạn',
    icon: CalendarClock,
    summary: 'Deadline chỉ đổi khi được duyệt. Mọi lần đổi đều được lưu trong “Lịch sử deadline” của task.',
    rules: [
      { text: 'Người phụ trách không tự đổi deadline. Muốn dời thì bấm “Xin dời deadline” (task đã quá hạn thì nút có màu đỏ: “Trễ deadline – xin dời hạn”).', audience: ['staff'], important: true },
      { text: 'Xin dời bắt buộc ghi lý do. Trong lúc chờ duyệt, deadline cũ vẫn áp dụng.', audience: ['staff'] },
      { text: 'Mỗi task chỉ có 1 yêu cầu dời hạn đang chờ xử lý. Phải xử lý xong yêu cầu đó mới gửi được yêu cầu mới.' },
      {
        text: 'Task của chính mình thì ai cũng chỉ được XIN dời, kể cả Admin, Leader hay người giám sát. Không ai được tự duyệt yêu cầu dời hạn trên task mình phụ trách, và không tự sửa deadline trong phần Chỉnh sửa sau khi đã nhận việc.',
        audience: ['leader', 'admin', 'supervisor'],
        important: true,
        note: 'Yêu cầu được chuyển cho Leader/người giám sát khác của dự án; không còn ai thì chuyển cho Admin khác.',
      },
      { text: 'Leader/Admin duyệt thì deadline đổi và không tính trễ theo hạn cũ. Từ chối thì giữ hạn cũ.', audience: ['leader', 'admin'] },
      {
        text: 'Task đã quá hạn ở dự án có người giám sát: Leader duyệt xong vẫn phải chờ người giám sát xác nhận. Chưa được xác nhận thì vẫn tính trễ.',
        audience: ['leader', 'supervisor', 'staff'],
        important: true,
        note: 'Leader tự dời hạn cho task đã quá hạn cũng phải chờ người giám sát xác nhận. Dự án không có người giám sát thì Leader duyệt là đủ.',
      },
      { text: 'Task đã quá hạn hoặc đang có yêu cầu dời hạn thì không sửa được deadline trong phần Chỉnh sửa, phải dùng nút “Dời deadline”.', audience: ['leader', 'admin'] },
      { text: 'Hạn mới phải nằm trong thời gian của đợt. Cần lâu hơn ngày nghiệm thu thì Leader xin gia hạn đợt.' },
      { text: 'Lịch sử deadline ghi hạn cũ, hạn mới, lý do, người xin, người duyệt và thời điểm. Không xoá được.' },
    ],
  },
  {
    id: 'kpi-ca-nhan',
    title: 'KPI đúng hạn của nhân sự',
    icon: Target,
    summary: 'Dùng để đánh giá và xét thưởng hằng tháng (trang Workload → KPI đúng hạn).',
    rules: [
      { text: 'Tính trên các task có deadline nằm trong tháng, theo ngày giờ Việt Nam. So sánh theo ngày, không theo giờ.' },
      { text: 'Đúng hạn: lần nộp duyệt đầu tiên rơi vào trước hoặc đúng ngày deadline.', important: true },
      { text: 'Trễ hạn: lần nộp duyệt đầu tiên rơi vào sau ngày deadline. Chưa nộp mà đã qua deadline thì tính là đang trễ.', important: true },
      { text: 'Thời gian chờ khách duyệt và các vòng chỉnh sửa sau lần nộp đầu không làm task bị tính trễ.' },
      { text: 'Xin dời deadline có lý do và được duyệt thì tính theo hạn mới, không bị tính trễ.' },
      { text: 'Yêu cầu bị từ chối, hoặc đang chờ người giám sát xác nhận, thì vẫn tính theo hạn cũ.' },
      { text: 'Báo bận (chưa nhận việc) không tính trễ, chỉ được đếm số lần.' },
      { text: 'Admin xem KPI của toàn bộ nhân sự. Leader xem KPI trong các dự án mình phụ trách.', audience: ['admin', 'leader'] },
    ],
  },
  {
    id: 'lich-len-bai',
    title: 'Lịch lên bài và KPI đợt',
    icon: Radio,
    summary: 'KPI của đợt được đo bằng số bài thực sự đã lên sóng (post, video).',
    rules: [
      { text: 'Task lịch lên bài phải có ngày giờ air và loại nội dung (Post hoặc Video).', audience: ['leader', 'admin'], important: true },
      { text: 'Khi tạo đợt, Leader/Admin đặt KPI: cần air bao nhiêu post, bao nhiêu video. Có thể sửa trong lúc đợt đang chạy.', audience: ['leader', 'admin'] },
      { text: 'Bài đã đăng thì bấm “Xác nhận đã air” (dán link bài đăng nếu có). Chỉ task đã Hoàn thành mới xác nhận được.', audience: ['staff', 'leader'], important: true },
      { text: 'Chỉ bài đã xác nhận air mới được tính vào KPI đợt. Task hoàn thành mà chưa xác nhận thì chưa được tính.', important: true },
      { text: 'Bấm nhầm thì người phụ trách hoặc Leader có thể “Huỷ xác nhận”.', audience: ['staff', 'leader'] },
      { text: 'Chưa đạt KPI vẫn nghiệm thu được. Lúc nghiệm thu, số liệu KPI được chốt lại và không đổi nữa.', audience: ['leader', 'admin'] },
      { text: 'Dự án có người giám sát: KPI chỉ được ghi nhận chính thức sau khi người giám sát bấm “Chốt KPI”. Dự án không có người giám sát: ghi nhận ngay khi nghiệm thu.', audience: ['supervisor', 'leader', 'admin'] },
    ],
  },
  {
    id: 'nguoi-giam-sat',
    title: 'Người giám sát dự án',
    icon: ShieldCheck,
    summary: 'Admin được gán theo dõi dự án, kiểm soát các quyết định ảnh hưởng đến KPI.',
    rules: [
      { text: 'Nhận thông báo mọi việc liên quan đến deadline: báo bận, xin dời, kết quả duyệt, Leader tự dời hạn.', audience: ['supervisor'] },
      { text: 'Xác nhận hoặc từ chối dời hạn đối với task đã quá hạn. Người giám sát có thể quyết định ngay, không cần chờ Leader duyệt trước.', audience: ['supervisor'], important: true },
      { text: 'Chốt KPI của đợt sau khi nghiệm thu, kèm nhận xét nếu cần.', audience: ['supervisor'] },
      { text: 'Gán người giám sát chỉ để theo dõi dự án, không cấp thêm quyền nào khác ngoài quyền Admin sẵn có.', audience: ['admin'] },
    ],
  },
  {
    id: 'tai-lieu-binh-luan',
    title: 'Tài liệu, link và bình luận',
    icon: MessagesSquare,
    summary: 'Mọi trao đổi và tài liệu của task để ngay trong task.',
    rules: [
      { text: 'Đính kèm tài liệu bằng link (Google Drive, Docs, Sheets, Slides, Figma, Canva…) hoặc bấm “Tải tệp” để tải ảnh, PDF, Word, Excel, PowerPoint, ZIP (tối đa 20 MB/tệp). Tối đa 50 đính kèm mỗi task. Video và tệp nặng hãy gửi link Drive.' },
      { text: 'Mô tả task và bình luận soạn được chữ đậm, nghiêng, tiêu đề, danh sách, link; dán hoặc kéo thả ảnh thẳng vào ô soạn thảo để chèn ảnh. Bấm vào ảnh để xem phóng to.' },
      { text: 'Tài liệu chung của dự án (brand guideline, brief tổng, thư mục Drive…) để ở mục “Tài liệu dự án” trên trang dự án: mọi người xem được, Leader/Admin thêm và gỡ.' },
      { text: 'Người được thêm link: Leader, người phụ trách và người phối hợp. Người được gỡ link: Leader hoặc chính người đã thêm.' },
      { text: 'Link Google có thể xem nhanh ngay trong app. Muốn chỉnh sửa thì bấm “Mở trong Google”. File phải được chia sẻ quyền xem thì mới xem được.' },
      { text: 'Mọi người xem được task đều bình luận được. Chỉ xoá được bình luận của chính mình (Admin xoá được mọi bình luận). Bình luận đã xoá vẫn để lại dấu “đã bị xoá”.' },
      { text: 'Góp ý cho bài, nhắc việc, hỏi đáp thì viết vào bình luận của task, hạn chế nhắn riêng, để người khác cùng theo dõi được.' },
    ],
  },
  {
    id: 'thong-bao',
    title: 'Thông báo',
    icon: BellRing,
    summary: 'Hệ thống tự báo đúng người khi có việc cần làm. Bạn không tự nhận thông báo về thao tác của chính mình.',
    rules: [
      { text: 'Người phụ trách được báo khi: được giao task, bài được duyệt hoặc bị trả về, khách duyệt hoặc yêu cầu sửa, task chuyển trạng thái, deadline được dời hoặc yêu cầu dời có kết quả.', audience: ['staff'] },
      { text: 'Người duyệt (hoặc Leader) được báo khi có bài nộp chờ duyệt.', audience: ['leader', 'staff'] },
      { text: 'Leader được báo khi task được tiếp nhận, bị báo bận, có yêu cầu dời deadline, hoặc có bài vừa xác nhận air.', audience: ['leader'] },
      { text: 'Mở thông báo sẽ đi thẳng tới task liên quan. Kiểm tra mục Thông báo ít nhất mỗi đầu giờ làm việc.' },
      { text: 'Hệ thống tự nhắc: 8:00 gửi bản tin việc trong ngày qua Zalo; 16:00 nhắc task đến hạn ngày mai chưa nộp; task giao 4 giờ chưa tiếp nhận sẽ được nhắc, quá 24 giờ thì Leader được báo.', audience: ['staff', 'leader'], important: true },
      { text: 'Task quá hạn 1 ngày sẽ được báo cho Leader, quá hạn 3 ngày báo người giám sát (hoặc Admin). Task đã báo bận không bị báo quá hạn.', audience: ['leader', 'supervisor', 'admin', 'staff'] },
      { text: 'Nên kết nối Zalo (trang Thông báo → “Kết nối Zalo”) để nhận ngay các việc cần làm: được giao task, bài cần duyệt, bị trả về, xin dời deadline… Nhóm Zalo của dự án chỉ nhận tin chung (việc mới, bài đã air, khách duyệt), không có thông tin KPI cá nhân.' },
      { text: 'Mục “Cần bạn xử lý” ở đầu trang Việc của tôi gom mọi việc đang chờ chính bạn: bài cần duyệt, yêu cầu dời deadline, task bị báo bận, xác nhận dời hạn và chốt KPI (người giám sát), xin gia hạn đợt (Admin). Số việc này được cộng vào con số cạnh “Việc của tôi” trên menu.', audience: ['leader', 'supervisor', 'admin', 'staff'] },
    ],
  },
  {
    id: 'du-lieu',
    title: 'Lưu trữ và dữ liệu',
    icon: BadgeCheck,
    summary: 'Dữ liệu được giữ lại để đối chiếu và làm báo cáo.',
    rules: [
      { text: 'Task không bị xoá hẳn mà chỉ được lưu trữ. Lịch sử vẫn được giữ lại. Leader/Admin lưu trữ task không còn cần làm.', audience: ['leader', 'admin'] },
      { text: 'Mọi thay đổi trên task đều được ghi lại: ai làm, làm gì, lúc nào. Đây là căn cứ khi đối chiếu KPI.' },
      { text: 'Báo cáo nghiệm thu là số liệu chốt tại thời điểm nghiệm thu, các thay đổi sau đó không làm thay đổi báo cáo.' },
      { text: 'Không chia sẻ tài khoản. Mỗi người dùng tài khoản riêng để lịch sử và KPI ghi đúng người.', important: true },
    ],
  },
];

/** Icon cho phần Thuật ngữ */
export const GLOSSARY_ICON = BookOpenText;
