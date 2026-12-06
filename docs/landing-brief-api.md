# Landing page → gửi brief vào hệ thống

Form brief 6 bước (`ProjectBriefPage`) gửi về API công khai; brief vào trang **Khách hàng tiềm năng** (`/dashboard/leads`, chỉ Admin) và mọi Admin nhận thông báo.

## Endpoint
`POST {API}/public/briefs` – không cần đăng nhập, body JSON = đúng `BriefValues` của form (+ trường tuỳ chọn):

| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| `brand`, `industry` | ✓ | ≤ 200 ký tự |
| `market`, `links` | | |
| `brandType` | ✓ | nhãn đã chọn, VD "Doanh nghiệp (Business Brand)" |
| `goals`, `platforms` | ✓ | mảng chuỗi (≤ 10 phần tử) |
| `package`, `budget`, `timing` | ✓ | nhãn đã chọn |
| `qVideo`, `qPost` | | số hoặc chuỗi số, `""` = bỏ trống |
| `name`, `phone`, `email` | ✓ | email hợp lệ |
| `channel`, `note` | | `note` ≤ 2000 ký tự |
| `website` | | **ô ẩn chống bot** – để trống; có giá trị thì brief bị bỏ qua |
| `pageUrl`, `utm: { source, medium, campaign }` | | đo nguồn quảng cáo |

Phản hồi: `201 { "success": true }`. Lỗi: `400 VALIDATION_FAILED` (kèm `details`), `429` gửi quá 5 lần/10 phút/IP. Gửi lại cùng email + SĐT trong 10 phút không tạo bản trùng.

## Địa chỉ `{API}`
- Landing **cùng tên miền** với web nội bộ (VD `ten-mien.vn` và `ten-mien.vn/dashboard`): dùng `/dashboard/api` – cùng nguồn, không cần CORS.
- Landing **khác tên miền**: dùng địa chỉ API trực tiếp (`https://api.ten-mien.vn/api`) và thêm tên miền landing vào `LANDING_ORIGINS` của API.

## Code cho `ProjectBriefPage.tsx`
Thay hàm `submit` (thêm state `sending`, `submitError`):

```tsx
const BRIEF_API = process.env.NEXT_PUBLIC_BRIEF_API ?? "/dashboard/api/public/briefs";

const [sending, setSending] = useState(false);
const [submitError, setSubmitError] = useState("");

const submit = useCallback(async () => {
  if (currentStep !== 5 || sending) return;
  setSending(true);
  setSubmitError("");
  try {
    const params = new URLSearchParams(window.location.search);
    const response = await fetch(BRIEF_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        website: "", // ô ẩn chống bot – nếu thêm <input name="website"> ẩn vào form thì gửi giá trị của nó
        pageUrl: window.location.href,
        utm: {
          source: params.get("utm_source") ?? "",
          medium: params.get("utm_medium") ?? "",
          campaign: params.get("utm_campaign") ?? "",
        },
      }),
    });
    if (response.status === 429) throw new Error("Bạn đã gửi nhiều lần, vui lòng thử lại sau ít phút.");
    if (!response.ok) throw new Error("Gửi brief chưa thành công, vui lòng thử lại hoặc liên hệ Zalo QCC.");
    setCompleted(true);
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  } catch (error) {
    setSubmitError(error instanceof Error ? error.message : "Gửi brief chưa thành công.");
  } finally {
    setSending(false);
  }
}, [currentStep, sending, values]);
```

Truyền `sending` / `submitError` xuống `Step06Review` để khoá nút "Gửi brief" khi đang gửi và hiện lỗi dưới nút.
