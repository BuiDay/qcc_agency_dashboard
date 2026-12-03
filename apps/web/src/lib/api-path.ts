// Đường dẫn gọi API từ trình duyệt: luôn đi qua `${basePath}/api` (Next chuyển tiếp tới backend).
// basePath lấy từ next.config (NEXT_PUBLIC_BASE_PATH, mặc định /dashboard).
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** apiPath('/tasks') → '/dashboard/api/tasks' */
export const apiPath = (path: string) => `${BASE_PATH}/api${path.startsWith('/') ? path : `/${path}`}`;
