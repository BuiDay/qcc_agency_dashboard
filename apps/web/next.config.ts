import type { NextConfig } from 'next';

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') ??
  'http://localhost:3001/api';

/**
 * Đường dẫn gốc của web (VD ten-mien.vn/dashboard/...). Đặt NEXT_PUBLIC_BASE_PATH="" để chạy ở gốc tên miền.
 * Phải khớp WEB_BASE_PATH của API (đường dẫn cookie đăng nhập). Đổi giá trị cần build lại web.
 */
const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '/dashboard';
const basePath = rawBasePath ? `/${rawBasePath.replace(/^\/+|\/+$/g, '')}` : '';

const nextConfig: NextConfig = {
  basePath,
  // Cho code phía trình duyệt biết đường dẫn gốc (gọi API qua `${basePath}/api`)
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  async redirects() {
    // Vào gốc tên miền → chuyển tới web
    return basePath ? [{ source: '/', destination: basePath, basePath: false, permanent: false }] : [];
  },
  async rewrites() {
    return [
      {
        // Tự gắn basePath: /dashboard/api/* → API
        source: '/api/:path*',
        destination: `${apiBaseUrl}/:path*`,
      },
    ];
  },
};

export default nextConfig;
